import { referenceTableSizes, type ChartRevision } from './charts.ts';
import { seededRandom } from './drill.ts';
import type { ProfileRevision } from './opponents.ts';
import { bbSeat } from './positions.ts';
import { reviewPracticeDecision } from './practiceReview.ts';
import { replayHand, type Replay } from './replay.ts';
import { advance, createSimulation, heroAct, stepSeed, type Simulation } from './sim.ts';
import { OPPONENT_TYPES, type Blinds, type HandAction, type HandRecord, type OpponentType, type RandomOpponentChoice } from './types.ts';

export interface TournamentLevel extends Blinds {
  hands: number;
}

export interface TournamentConfig {
  name: string;
  format?: 'hyper' | 'other';
  buyIn: number;
  stacks: number[];
  payouts: number[];
  levels: TournamentLevel[];
  opponents: RandomOpponentChoice;
  randomizeStacks?: true;
}

export const HYPER_DEFAULTS: TournamentConfig = {
  name: '7-player hyper',
  buyIn: 200,
  stacks: Array<number>(7).fill(2500),
  payouts: [900, 500, 0, 0, 0, 0, 0],
  levels: [100, 150, 200, 300, 400, 600, 1000, 1500, 2000, 3000].map((bb) =>
    ({ sb: bb / 2, bb, ante: bb, anteType: 'bb' as const, hands: 4 })),
  opponents: 'mixed',
};

export const DEEP_STACK_DEFAULTS: TournamentConfig = {
  ...HYPER_DEFAULTS,
  name: '7-player deep stack',
  format: 'other',
  stacks: Array<number>(7).fill(5000),
  levels: [50, 80, 100, 150, 200, 300, 400, 600, 800, 1200, 1600, 2400, 3200, 4800].map((bb) =>
    ({ sb: Math.floor(bb / 2), bb, ante: bb, anteType: 'bb' as const, hands: 12 })),
};

export type TournamentProfiles = Record<OpponentType, ProfileRevision>;

interface Finish {
  place: number;
  tied: number;
  prize: number;
}

interface Player {
  seat: number;
  type: OpponentType;
  stack: number;
  finish: Finish | null;
}

interface DealtHand {
  sim: Omit<Simulation, 'preflopCharts'>;
  lineup: number[];
  level: number;
  chartRefs: { id: string; revision: number }[];
}

interface CompletedHand {
  id: string;
  number: number;
  level: number;
  net: number;
  eliminated: number[];
}

export interface Tournament {
  id: string;
  createdAt: string;
  seed: number;
  config: TournamentConfig;
  /** Dealt layout when the configured stacks were used as a chip budget. */
  startingStacks?: number[];
  players: Player[];
  profiles: Record<OpponentType, number>;
  current: DealtHand | null;
  history: CompletedHand[];
}

export interface TournamentSummary {
  id: string;
  name: string;
  createdAt: string;
  buyIn: number;
  fieldSize: number;
  randomized: boolean;
  remaining: number;
  level: number;
  completed: number;
  finish: Finish | null;
}

export interface TournamentView extends TournamentSummary {
  revision: number;
  config: TournamentConfig;
  players: Player[];
  history: CompletedHand[];
  handsUntilIncrease: number | null;
  nextLevel: number;
  table: { hand: HandRecord; done: boolean; lineup: number[] } | null;
}

const HERO = 1;
const maxAmount = Math.floor(Number.MAX_SAFE_INTEGER / 100);
const amount = (value: unknown, minimum = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maxAmount;
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function tournamentConfigProblem(value: unknown): string | null {
  if (!object(value)) return 'Enter tournament settings.';
  const { name, buyIn, stacks, payouts, levels, opponents, randomizeStacks, format } = value;
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || !amount(buyIn)) return 'Enter a name and a valid buy-in.';
  if (format !== undefined && format !== 'hyper' && format !== 'other') return 'Choose a supported tournament format.';
  if (!Array.isArray(stacks) || stacks.length < 2 || stacks.length > 7 || !stacks.every((stack) => amount(stack, 1))) {
    return 'Enter a positive whole-chip starting stack for each of 2–7 players.';
  }
  const total = stacks.reduce((sum, stack) => sum + stack, 0);
  if (!amount(total, 1)) return 'The total starting stack is too large.';
  if (randomizeStacks !== undefined && randomizeStacks !== true) return 'Choose a supported starting stack mode.';
  if (randomizeStacks && total === stacks.length) return 'Add more starting chips to deal unequal stacks.';
  if (!Array.isArray(payouts) || payouts.length !== stacks.length || !amount(payouts[0], 1) ||
      !payouts.every((prize, index) => amount(prize) && (index === 0 || prize <= payouts[index - 1]))) {
    return 'Enter payouts in descending order with a positive first prize. Use zero for an unpaid place.';
  }
  if (!Array.isArray(levels) || !levels.length) return 'Enter at least one blind level.';
  let previous = 0;
  for (const level of levels) {
    if (!object(level) || !amount(level.bb, previous + 1) || !amount(level.sb, 1) || level.sb >= level.bb ||
        !amount(level.ante) || !amount(level.hands, 1) ||
        !['none', 'bb', 'each'].includes(String(level.anteType)) || (level.anteType === 'none' && level.ante !== 0)) {
      return 'Enter increasing big blinds, smaller positive small blinds, and valid ante and hand counts.';
    }
    previous = level.bb;
  }
  if (opponents !== 'mixed' && !OPPONENT_TYPES.includes(opponents as OpponentType)) return 'Choose an opponent type.';
  return null;
}

export class TournamentError extends Error {}

function randomStartingStacks(stacks: number[], seed: number): number[] {
  const random = seededRandom(stepSeed(seed, -3));
  const count = stacks.length;
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const total = sum(stacks);
  const reserve = Math.max(1, Math.floor(total / (2 * count)));
  const pool = total - reserve * count;
  const weights = stacks.map(() => 1 + Math.floor(random() * 16));
  const weightTotal = sum(weights);
  const dealt = weights.map((weight) => reserve + Math.floor(pool * weight / weightTotal));
  const first = Math.floor(random() * count);
  const remainder = total - sum(dealt);
  for (let i = 0; i < remainder; i++) dealt[(first + i) % count]++;
  if (dealt.every((stack) => stack === dealt[0])) {
    const shift = Math.max(1, Math.floor(dealt[0] / 4));
    dealt[first] += shift;
    dealt[(first + 1) % count] -= shift;
  }
  return dealt;
}

export function newTournament(id: string, seed: number, config: TournamentConfig, profiles: TournamentProfiles): Tournament {
  const problem = tournamentConfigProblem(config);
  if (problem) throw new TournamentError(problem);
  const random = seededRandom(stepSeed(seed, -2));
  const startingStacks = config.randomizeStacks ? randomStartingStacks(config.stacks, seed) : undefined;
  return {
    id, seed, config: structuredClone(config), createdAt: new Date().toISOString(),
    ...(startingStacks ? { startingStacks } : {}),
    players: (startingStacks ?? config.stacks).map((stack, index) => ({
      seat: index + 1, stack, finish: null,
      type: index === 0 ? 'unknown' : config.opponents === 'mixed'
        ? OPPONENT_TYPES[Math.floor(random() * OPPONENT_TYPES.length)] : config.opponents,
    })),
    profiles: { unknown: profiles.unknown.revision, regular: profiles.regular.revision, rookie: profiles.rookie.revision },
    current: null,
    history: [],
  };
}

function levelAt(config: TournamentConfig, completed: number) {
  for (let index = 0; index < config.levels.length - 1; index++) {
    const { hands } = config.levels[index];
    if (completed < hands) return { index, untilIncrease: hands - completed };
    completed -= hands;
  }
  return { index: config.levels.length - 1, untilIncrease: null };
}

function currentDone(tournament: Tournament): boolean {
  return !!tournament.current && tournament.current.sim.hand.id === tournament.history.at(-1)?.id;
}

export function tournamentSummary(tournament: Tournament): TournamentSummary {
  const { id, config, createdAt, players, current, history } = tournament;
  return {
    id, createdAt, name: config.name, buyIn: config.buyIn, fieldSize: players.length, randomized: config.randomizeStacks === true,
    remaining: players.filter((player) => player.stack > 0).length,
    level: (current?.level ?? 0) + 1, completed: history.length, finish: players[HERO - 1].finish,
  };
}

export function tournamentView(tournament: Tournament, revision: number): TournamentView {
  const { current, config, history, players } = tournament;
  const done = currentDone(tournament);
  const hand = current?.sim.hand;
  const upcoming = levelAt(config, history.length);
  // Never send unrevealed opponent cards or the unrevealed runout for a live hand.
  // The deal seed could reconstruct those cards and is kept on the server too.
  const visible = hand && !done && hand.origin.kind === 'simulated'
    ? { ...hand, origin: { ...hand.origin, seed: 0 },
      holeCards: { [hand.heroSeat]: hand.holeCards[hand.heroSeat] } }
    : hand;
  return {
    ...tournamentSummary(tournament),
    config: tournament.startingStacks ? { ...config, stacks: tournament.startingStacks } : config,
    players, history, revision,
    handsUntilIncrease: upcoming.untilIncrease,
    nextLevel: upcoming.index + 1,
    table: current && visible ? { hand: visible, lineup: current.lineup, done } : null,
  };
}

function buttonFor(tournament: Tournament, lineup: number[]): number {
  const previous = tournament.current;
  if (!previous) return 1 + Math.floor(seededRandom(stepSeed(tournament.seed, -1))() * lineup.length);
  const { buttonSeat, settings } = previous.sim.hand;
  const next = (after: number) => lineup.find((seat) => seat > after) ?? lineup[0];
  if (lineup.length === 2) {
    const previousBB = previous.lineup[bbSeat(buttonSeat, settings.tableSize) - 1];
    const nextBB = next(previousBB);
    return lineup[0] === nextBB ? 2 : 1;
  }
  return lineup.indexOf(next(previous.lineup[buttonSeat - 1])) + 1;
}

function settle(tournament: Tournament, replay: Replay): HandRecord {
  const { sim, lineup, level } = tournament.current!;
  const { hand } = sim;
  const net = replay.outcome?.net;
  if (!net || currentDone(tournament)) throw new Error('The hand must finish before it can be settled.');

  const startingStacks = tournament.players.map((player) => player.stack);
  const nextStacks = [...startingStacks];
  lineup.forEach((seat, i) => { nextStacks[seat - 1] += net[i + 1]; });
  const sum = (stacks: number[]) => stacks.reduce((total, stack) => total + stack, 0);
  if (nextStacks.some((stack) => !Number.isSafeInteger(stack) || stack < 0) || sum(startingStacks) !== sum(nextStacks)) {
    throw new Error('The tournament chip total did not balance.');
  }
  tournament.players.forEach((player, i) => { player.stack = nextStacks[i]; });
  const eliminated = lineup.filter((seat) => nextStacks[seat - 1] === 0)
    .sort((a, b) => startingStacks[b - 1] - startingStacks[a - 1] || a - b);
  const alive = tournament.players.filter((player) => player.stack > 0);
  let place = alive.length + 1;
  for (let start = 0; start < eliminated.length;) {
    const stack = startingStacks[eliminated[start] - 1];
    let end = start + 1;
    while (end < eliminated.length && startingStacks[eliminated[end] - 1] === stack) end++;
    const tied = end - start;
    const prize = sum(tournament.config.payouts.slice(place - 1, place - 1 + tied));
    // Whole cents are shared evenly. Any remainder goes to the lowest original seat numbers.
    eliminated.slice(start, end).forEach((seat, i) => {
      tournament.players[seat - 1].finish = { place, tied, prize: Math.floor(prize / tied) + (i < prize % tied ? 1 : 0) };
    });
    place += tied;
    start = end;
  }
  if (alive.length === 1) alive[0].finish = { place: 1, tied: 1, prize: tournament.config.payouts[0] };
  tournament.history.push({ id: hand.id, number: tournament.history.length + 1, level: level + 1, net: net[hand.heroSeat], eliminated });
  hand.notes = sim.notes.join('\n');
  return hand;
}

export function dealTournamentHand(tournament: Tournament, profiles: TournamentProfiles, charts: ChartRevision[], seed: number): HandRecord | null {
  if (tournament.players[HERO - 1].finish || (tournament.current && !currentDone(tournament))) {
    throw new TournamentError('The next hand is available after the current hand ends and while you have chips.');
  }
  const number = tournament.history.length + 1;
  const players = tournament.players.filter((player) => player.stack > 0);
  const lineup = players.map((player) => player.seat);
  const buttonSeat = buttonFor(tournament, lineup);
  const heroSeat = lineup.indexOf(HERO) + 1;
  const { index: level } = levelAt(tournament.config, tournament.history.length);
  const { sb, bb, ante, anteType } = tournament.config.levels[level];
  const seats = players.map((player, i) => ({ seat: i + 1, name: `Player ${player.seat}`, stack: player.stack, type: player.type }));
  const seatTypes = Object.fromEntries(seats.map((seat) => [seat.seat, seat.type]));
  const sizes = referenceTableSizes('tournament', lineup.length);
  const preflopCharts = charts.filter(({ chart }) => chart.spot.gameType === 'tournament' && sizes.includes(chart.spot.tableSize));
  const sim = createSimulation({
    id: `${tournament.id}-${number}`, label: `${tournament.config.name} · Hand ${number}`,
    settings: {
      game: { type: 'tournament', format: tournament.config.format ?? 'hyper', buyIn: tournament.config.buyIn, name: tournament.config.name, level: level + 1,
        playersRemaining: lineup.length, chipAmounts: true },
      tableSize: lineup.length, blinds: { sb, bb, ante, anteType }, defaultStack: null,
    },
    buttonSeat, heroSeat, seats, types: seatTypes, profiles, preflopCharts,
    start: { kind: 'tournament', tournamentId: tournament.id, handNumber: number },
    prior: [], knownHole: {}, knownBoard: [], seed,
  });
  const status = advance(sim, profiles);
  const { preflopCharts: _, ...stored } = sim;
  tournament.current = {
    sim: stored, lineup, level,
    chartRefs: preflopCharts.map(({ chart, revision }) => ({ id: chart.id, revision })),
  };
  return status.kind === 'done' ? settle(tournament, status.replay) : null;
}

export function actInTournament(
  tournament: Tournament, action: HandAction, profiles: TournamentProfiles, charts: ChartRevision[],
): HandRecord | null {
  if (!tournament.current || currentDone(tournament) || tournament.players[HERO - 1].finish) throw new TournamentError('There is no decision to play.');
  const sim = { ...tournament.current.sim, preflopCharts: charts };
  const review = reviewPracticeDecision(sim.hand, replayHand(sim.hand), action, { charts, profiles });
  const status = heroAct(sim, action, profiles);
  if ('error' in status) throw new TournamentError(status.error);
  if (review) (sim.hand.decisionReviews ??= []).push(review);
  return status.kind === 'done' ? settle(tournament, status.replay) : null;
}
