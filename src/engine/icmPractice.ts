import { ALL_CARDS, isCard } from './cards.ts';
import { dealCards, seededRandom } from './drill.ts';
import { encodeRankCard, sevenCardRanker } from './evaluator.ts';
import { newHand } from './hand.ts';
import { icmEquity } from './icm.ts';
import { bbSeat, positionNames, preflopOrder, sbSeat, seatAfter } from './positions.ts';
import { ALL_CLASSES, cardsToClass, parseRange } from './range.ts';
import { computePots, replayHand, type TableState } from './replay.ts';
import { splitPot } from './showdown.ts';
import { UNITS_PER_BB, type Blinds, type Card, type HandAction, type Units } from './types.ts';

export const ICM_POSITIONS = preflopOrder(7);
const BUTTON = ICM_POSITIONS.length;
const BIG_BLIND = bbSeat(BUTTON, BUTTON);
const SMALL_BLIND = sbSeat(BUTTON, BUTTON);
const positions = positionNames(BUTTON, BUTTON);
const practiceHands = [...parseRange('22+, A2s+, A9o+, KTs+, KJo+, QTs+, QJo, JTs, T9s').weights.keys()];
export const ICM_REFERENCE = {
  revision: 1,
  trials: 200_000,
  seed: 4879,
  model: 'Malmuth–Harville ICM',
};

export type IcmMode = 'call' | 'shove';

export interface IcmPracticeInput {
  /** Earlier saved attempts are button shove defense. */
  mode?: IcmMode;
  /** Stacks in preflop position order, before posting. */
  stacks: (Units | null)[];
  blinds: Blinds;
  hero: (Card | null)[];
  range: string;
  /** First place to seventh, in cents. Null means an unknown prize. */
  payouts: (number | null)[];
  /** Seed used to deal the stacks and cards, when generated. */
  dealSeed?: number;
}

export const FINAL_TABLE_PRACTICE: IcmPracticeInput = {
  stacks: [2400, 900, 400, 1400, 2000, 200, 1200],
  blinds: { sb: 50, bb: UNITS_PER_BB, ante: 100, anteType: 'bb' },
  hero: ['As', 'Jd'],
  range: '55+, A8s+, A9o+, KJs+, QJs',
  payouts: [15000, 10000, 6500, 4500, 3000, 2000, 1000],
};

export const SMALL_BLIND_PRACTICE: IcmPracticeInput = {
  ...FINAL_TABLE_PRACTICE,
  mode: 'shove',
  stacks: [2400, 900, 400, 1400, 200, 1200, 2000],
  hero: ['Qs', 'Jd'],
  range: '22+, A2s+, A2o+, K7s+, K9o+, Q9s+, QTo+, J9s+, JTo, T9s:50',
};

export function randomIcmSpot(blinds: Blinds, seed: number, mode: IcmMode = 'call') {
  if (blinds.sb > blinds.bb || (mode === 'shove' && blinds.sb === blinds.bb)) return null;
  const random = seededRandom(seed);
  const otherPosition = mode === 'shove' ? 'SB' : 'BTN';
  const shortStackPositions = ICM_POSITIONS.filter((position) => position !== 'BB' && position !== otherPosition);
  const shortPosition = shortStackPositions[Math.floor(random() * shortStackPositions.length)];
  const stacks = ICM_POSITIONS.map((position) => {
    const inShove = position === otherPosition || position === 'BB';
    // Sample in half-BB steps, with one short stack away from the all-in.
    const [min, max] = inShove ? [10, mode === 'shove' ? 30 : 40] : position === shortPosition ? [3, 10] : [6, 70];
    const depth = min + Math.floor(random() * (max - min + 1));
    const ante = blinds.anteType === 'each' || (blinds.anteType === 'bb' && position === 'BB') ? blinds.ante : 0;
    return ante + depth * (blinds.bb / 2);
  });
  if (!Number.isSafeInteger(stacks.reduce((sum, stack) => sum + stack, 0))) return null;
  const hero = dealCards(Math.floor(random() * 0x100000000), practiceHands);
  return { stacks, hero, dealSeed: seed };
}

export type IcmChoice = IcmMode | 'fold';

interface IcmOutcome {
  name: 'Fold' | 'Shove and BB folds' | `${'Call' | 'Shove'} and ${'win' | 'lose' | 'tie'}`;
  chance: number | null;
  stacks: number[];
  payout: number | null;
}

export type IcmReview = {
  pot: Units;
  outcomes: IcmOutcome[];
  chip: IcmComparison;
  prize: IcmComparison | null;
  payoutIssue: string | null;
  reference: typeof ICM_REFERENCE;
} & (
  | { mode?: 'call'; price: Units }
  | { mode: 'shove'; raiseTo: Units; foldFrequency: number; price?: never }
);

export interface IcmAttempt {
  id: string;
  savedAt: string;
  choice: IcmChoice;
  input: IcmPracticeInput;
  review: IcmReview;
}

type IcmComparison = {
  fold: number;
  difference: number;
  /** Approximate 95% sampling margin for the difference from folding. */
  margin: number;
} & (
  | { call: number }
  | { shove: number; foldContribution: number; callContribution: number }
);

interface RangeEstimate {
  /** Exact fraction of the opponent's unblocked combos that take the action, weighted by frequency. */
  frequency: number;
  /** Win, tie, and loss estimates conditional on taking the action. */
  probabilities: number[];
}

let lastSample: { key: string; estimate: RangeEstimate } | null = null;

function rangeProbabilities(hero: [Card, Card], weights: ReadonlyMap<string, number>) {
  const [a, b] = [...hero].sort();
  const key = [a, b, ...ALL_CLASSES.map((hand) => weights.get(hand) ?? 0)].join('/');
  if (lastSample?.key === key) return lastSample.estimate;
  const available = ALL_CARDS.filter((card) => card !== a && card !== b);
  const deck = available.map(encodeRankCard);
  const combos: { first: number; second: number; ceiling: number }[] = [];
  let totalWeight = 0;
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      const weight = weights.get(cardsToClass(available[i], available[j])) ?? 0;
      if (!weight) continue;
      totalWeight += weight;
      combos.push({ first: deck[i], second: deck[j], ceiling: totalWeight });
    }
  }
  if (!combos.length) return { frequency: 0, probabilities: [0, 0, 0] };
  const heroHand = [encodeRankCard(a), encodeRankCard(b), 0, 0, 0, 0, 0];
  const villainHand = [0, 0, 0, 0, 0, 0, 0];
  const rank = sevenCardRanker();
  const random = seededRandom(ICM_REFERENCE.seed);
  const counts = [0, 0, 0];
  for (let trial = 0; trial < ICM_REFERENCE.trials; trial++) {
    const roll = random() * totalWeight;
    let low = 0;
    let high = combos.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (roll < combos[middle].ceiling) high = middle;
      else low = middle + 1;
    }
    const { first, second } = combos[low];
    villainHand[0] = first;
    villainHand[1] = second;
    // Draw a board without replacement, skipping the opponent's two cards.
    for (let slot = 0; slot < 5; slot++) {
      let index: number;
      do {
        index = slot + Math.floor(random() * (deck.length - slot));
      } while (deck[index] === first || deck[index] === second);
      const card = deck[index];
      deck[index] = deck[slot];
      deck[slot] = card;
      heroHand[slot + 2] = card;
      villainHand[slot + 2] = card;
    }
    const result = rank(heroHand) - rank(villainHand);
    counts[result > 0 ? 0 : result === 0 ? 1 : 2]++;
  }
  const probabilities = counts.map((count) => count / ICM_REFERENCE.trials);
  const frequency = totalWeight / (available.length * (available.length - 1) / 2 * 100);
  const estimate = { frequency, probabilities };
  lastSample = { key, estimate };
  return estimate;
}

const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function isIcmInput(value: unknown): value is IcmPracticeInput {
  const input = value as Partial<IcmPracticeInput> | null;
  return !!input
    && (input.mode === undefined || input.mode === 'call' || input.mode === 'shove')
    && Array.isArray(input.stacks) && input.stacks.length === BUTTON && input.stacks.every((stack) => stack === null || isAmount(stack))
    && Array.isArray(input.hero) && input.hero.length === 2 && input.hero.every((card) => card === null || isCard(card))
    && typeof input.range === 'string' && input.range.length <= 2000
    && (input.dealSeed === undefined || (isAmount(input.dealSeed) && input.dealSeed <= 0xffffffff))
    && Array.isArray(input.payouts) && input.payouts.length === BUTTON && input.payouts.every((prize) => prize === null || isAmount(prize))
    && !!input.blinds && isAmount(input.blinds.sb) && input.blinds.bb === UNITS_PER_BB && isAmount(input.blinds.ante)
    && ['none', 'each', 'bb'].includes(input.blinds.anteType);
}

function payoutProblem(payouts: (number | null)[]): string | null {
  if (payouts.some((amount) => amount === null)) return 'Enter every payout. Use $0 for an unpaid place.';
  if (payouts.some((amount, place) => place > 0 && amount! > payouts[place - 1]!)) return 'Payouts must descend from first place to seventh.';
  if (!payouts[0]) return 'Enter a positive first-place payout.';
  return null;
}

function compare(fold: number, outcomes: IcmOutcome[], value: (row: IcmOutcome) => number, bbFolded: IcmOutcome | null): IcmComparison {
  const call = outcomes.reduce((sum, row) => sum + row.chance! * value(row), 0);
  const variance = outcomes.reduce((sum, row) => sum + row.chance! * (value(row) - call) ** 2, 0);
  const margin = 1.96 * Math.sqrt(variance / ICM_REFERENCE.trials);
  if (!bbFolded) return { fold, call, difference: call - fold, margin };
  const foldFrequency = bbFolded.chance!;
  const foldContribution = foldFrequency * (value(bbFolded) - fold);
  const callContribution = (1 - foldFrequency) * (call - fold);
  const difference = foldContribution + callContribution;
  return { fold, shove: fold + difference, difference, margin: (1 - foldFrequency) * margin, foldContribution, callContribution };
}

export function reviewIcmSpot(input: IcmPracticeInput): { review: IcmReview; error: null } | { review: null; error: string } {
  if (!isIcmInput(input)) return { review: null, error: 'Enter valid cards, chip amounts and payouts.' };
  const { stacks, hero, blinds, range, payouts } = input;
  const shove = input.mode === 'shove';
  const heroSeat = shove ? SMALL_BLIND : BIG_BLIND;
  const heroIndex = ICM_POSITIONS.indexOf(positions[heroSeat]);
  const opponent = shove ? BIG_BLIND : BUTTON;
  if (stacks.some((stack) => !stack) || !Number.isSafeInteger(stacks.reduce<number>((sum, stack) => sum + (stack ?? 0), 0))) {
    return { review: null, error: 'Enter all seven positive starting stacks.' };
  }
  const [a, b] = hero;
  if (!a || !b || a === b) return { review: null, error: 'Enter two different hero cards.' };
  if (shove && blinds.sb >= blinds.bb) return { review: null, error: 'The small blind must be below 1 BB for the shove-or-fold spot.' };
  const rangeKeyword = shove ? range.trim().toLowerCase() : '';
  const foldAll = rangeKeyword === 'none';
  const parsed = rangeKeyword === 'all'
    ? { weights: new Map(ALL_CLASSES.map((hand) => [hand, 100])), errors: [] }
    : parseRange(foldAll ? '' : range);
  if (parsed.errors.length) return { review: null, error: parsed.errors[0] };
  if (parsed.weights.size === 0 && !foldAll) {
    return { review: null, error: shove ? 'Enter the big blind’s calling range or use “none” for always fold.' : 'Enter a shove range with at least one combo available.' };
  }
  const hand = newHand({
    game: { type: 'tournament', buyIn: 0, format: 'hyper', name: '', level: null, playersRemaining: BUTTON },
    tableSize: BUTTON, blinds, defaultStack: null,
  }, 'final-table-icm');
  hand.heroSeat = heroSeat;
  hand.holeCards = { [heroSeat]: [a, b] };
  hand.seats.forEach((seat) => { seat.stack = stacks[ICM_POSITIONS.indexOf(positions[seat.seat])]; });
  const start = replayHand(hand);
  const initial = start.final;
  if (!initial || !start.ok || initial.seats.some((seat) => !seat.stack)) {
    return { review: null, error: 'Check the blinds and antes. Every seat must have chips left after posting.' };
  }
  hand.actions = ICM_POSITIONS.slice(0, shove ? -2 : -3)
    .map((_, i): HandAction => ({ seat: seatAfter(BIG_BLIND, i + 1, BUTTON), type: 'fold' }));
  if (!shove) hand.actions.push(
    { seat: BUTTON, type: 'raise', to: initial.seats[BUTTON - 1].stack! },
    { seat: SMALL_BLIND, type: 'fold' },
  );
  const decision = replayHand(hand).frames.at(-1)?.legal;
  if (decision?.seat !== heroSeat || (shove ? !decision.canFold || !decision.canAggress : !decision.canCall)) {
    return { review: null, error: shove
      ? 'The small blind needs enough chips to shove and the big blind needs chips left to act.'
      : 'The button needs enough chips to raise all-in and the big blind needs a call decision.' };
  }
  const play = (...actions: HandAction[]) => replayHand({ ...hand, actions: [...hand.actions, ...actions] });
  const fold = play({ seat: heroSeat, type: 'fold' });
  const raise: HandAction[] = shove ? [{ seat: heroSeat, type: 'raise', to: decision.maxTo! }] : [];
  const call = play(...raise, { seat: shove ? opponent : heroSeat, type: 'call' });
  const bbFold = shove ? play(...raise, { seat: opponent, type: 'fold' }) : null;
  if (!fold.ok || !fold.final || !fold.outcome?.won || !call.ok || call.final?.phase !== 'showdown'
      || (bbFold && (!bbFold.ok || !bbFold.final || !bbFold.outcome?.won))) {
    return { review: null, error: 'The stack and blind setup must produce a heads-up all-in when called.' };
  }
  const { frequency, probabilities: [win, tie, lose] } = rangeProbabilities([a, b], parsed.weights);
  const pots = computePots(call.final);
  const payoutIssue = payoutProblem(payouts);
  const outcome = (name: IcmOutcome['name'], chance: number | null, state: TableState, won: Record<number, Units>): IcmOutcome => {
    const remaining = ICM_POSITIONS.map((position) => {
      const seat = state.seats.find((item) => item.position === position)!;
      return seat.stack! + (won[seat.seat] ?? 0);
    });
    return { name, chance, stacks: remaining, payout: payoutIssue ? null : icmEquity(remaining, payouts as number[], heroIndex) };
  };
  const awarded = (winner: number) => {
    const amounts: Record<number, Units> = {};
    for (const pot of pots) {
      const seat = pot.eligible.includes(winner) ? winner : pot.eligible[0];
      amounts[seat] = (amounts[seat] ?? 0) + pot.amount;
    }
    return amounts;
  };
  const split: Record<number, Units> = {};
  for (const pot of pots) {
    const shares = splitPot(pot.amount, pot.eligible, BUTTON, BUTTON);
    for (const [seat, amount] of Object.entries(shares)) split[Number(seat)] = (split[Number(seat)] ?? 0) + amount;
  }
  const folded = outcome('Fold', null, fold.final, fold.outcome.won);
  const bbFolded = bbFold?.final && bbFold.outcome?.won
    ? outcome('Shove and BB folds', 1 - frequency, bbFold.final, bbFold.outcome.won)
    : null;
  const label = shove ? 'Shove' : 'Call';
  const called = [
    outcome(`${label} and win`, win, call.final, awarded(heroSeat)),
    outcome(`${label} and lose`, lose, call.final, awarded(opponent)),
    outcome(`${label} and tie`, tie, call.final, split),
  ];
  const outcomes = bbFolded
    ? [folded, bbFolded, ...called.map((row) => ({ ...row, chance: frequency * row.chance! }))]
    : [folded, ...called];
  const chipNet = (row: IcmOutcome) => row.stacks[heroIndex] - stacks[heroIndex]!;
  return {
    error: null,
    review: {
      ...(shove ? { mode: 'shove', raiseTo: decision.maxTo!, foldFrequency: 1 - frequency } as const : { price: decision.toCall }),
      pot: pots.reduce((total, pot) => total + pot.amount, 0),
      outcomes,
      chip: compare(chipNet(folded), called, chipNet, bbFolded),
      prize: payoutIssue ? null : compare(folded.payout!, called, (row) => row.payout!, bbFolded),
      payoutIssue,
      reference: ICM_REFERENCE,
    },
  };
}
