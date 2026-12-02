import { countRunouts } from './allInEquity.ts';
import { ALL_CARDS, boardCardsForStreet } from './cards.ts';
import { classFrequencies, rangeOptionForAction, type ChartRevision } from './charts.ts';
import { evaluate, rankValue } from './evaluator.ts';
import { formatBB } from './money.ts';
import { profileActionFrequencies, type ProfileRevision } from './opponents.ts';
import { seatAfter } from './positions.ts';
import { cardsToClass } from './range.ts';
import { computePots, effectiveStack, potTotal, replayHand, type Replay } from './replay.ts';
import { splitPot } from './showdown.ts';
import { opponentView } from './sim.ts';
import type { Card, HandAction, HandRecord, OpponentType, PracticeDecisionReview, Street } from './types.ts';

export interface DecisionReferences {
  charts: ChartRevision[];
  profiles?: Partial<Record<OpponentType, ProfileRevision>>;
  opponentCharts?: ChartRevision[];
  startingChart?: ChartRevision;
}

const percent = (value: number) => `${(100 * value).toFixed(1)}%`;

function texture(board: Card[]): string {
  const ranks = new Set(board.map(rankValue));
  const mostSuited = Math.max(...board.map((card) => board.filter((other) => other[1] === card[1]).length));
  return [
    ranks.size < board.length ? 'Paired' : 'Unpaired',
    mostSuited >= 3 ? `${mostSuited} cards of one suit` : mostSuited === 2 ? 'Two cards of one suit' : 'Rainbow',
  ].join(' · ');
}

/** Build hand likelihoods from public actions using the references that actually drove the opponent. */
function modeledRange(hand: HandRecord, before: Replay, seat: number, hero: [Card, Card], board: Card[], references: DecisionReferences) {
  const origin = hand.origin.kind === 'simulated' ? hand.origin : null;
  const opponent = origin?.opponents.find((entry) => entry.seat === seat);
  const profile = opponent && references.profiles?.[opponent.type];
  if (!origin || !profile || profile.revision !== opponent?.profileRevision) return null;
  if (origin.start.kind === 'hand' && hand.actions.length < origin.start.sourceActionIndex) return null;
  const actions = before.actions.filter((row) => row.status === 'ok' && row.action.seat === seat);
  const weights: ((cards: [Card, Card]) => number)[] = [];
  const chartLabels = new Set<string>();
  for (const row of actions) {
    const snapshot = origin.opponentChartActions?.find((entry) => entry.actionIndex === row.index);
    if (snapshot) {
      const chart = (references.opponentCharts ?? references.charts).find(({ chart, revision }) =>
        chart.id === snapshot.chartId && revision === snapshot.chartRevision)?.chart;
      const option = chart && row.legal && rangeOptionForAction(chart, row.legal, row.action, hand.settings.blinds.bb, snapshot.depthDifference);
      if (!chart || !option) return null;
      chartLabels.add(`${chart.name} · rev ${snapshot.chartRevision}`);
      weights.push((cards) => (classFrequencies(chart, cardsToClass(...cards))[option.key] ?? 0) / 100);
      continue;
    }
    const historicalSpot = {
      ...hand, holeCards: { [seat]: hero }, board: board.slice(0, boardCardsForStreet(row.street!)),
      actions: hand.actions.slice(0, row.index),
    };
    const replay = replayHand(historicalSpot);
    if (!replay.next || replay.next.seat !== seat) return null;
    const view = opponentView(historicalSpot, replay, seat);
    weights.push((cards) => (profileActionFrequencies(profile.profile, { ...view, holeCards: cards })
      .find(({ action }) => action.type === row.action.type)?.frequency ?? 0) / 100);
  }
  const known = new Set([...hero, ...board]);
  const deck = ALL_CARDS.filter((card) => !known.has(card));
  const combos: { cards: [Card, Card]; weight: number }[] = [];
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      const cards: [Card, Card] = [deck[i], deck[j]];
      let weight = 1;
      for (const probability of weights) {
        weight *= probability(cards);
        if (weight === 0) break;
      }
      if (weight > 0) combos.push({ cards, weight });
    }
  }
  return combos.length ? { combos, profile, chartLabels: [...chartLabels] } : null;
}

function closingCallEquity(
  hand: HandRecord, before: Replay, hero: [Card, Card], board: Card[], opponent: number, pot: number,
  references: DecisionReferences,
) {
  const range = modeledRange(hand, before, opponent, hero, board, references);
  if (!range) return null;
  let samples = 0;
  let win = 0;
  let tie = 0;
  for (const { cards, weight } of range.combos) {
    const runouts = countRunouts({ hero, opponent: cards, board });
    samples += weight * runouts.boards;
    win += weight * runouts.wins;
    tie += weight * runouts.ties;
  }
  const tieAward = splitPot(pot, [hand.heroSeat, opponent], hand.buttonSeat, hand.settings.tableSize)[hand.heroSeat];
  const odds = (win + tie / 2) / samples;
  const ev = (win * pot + tie * tieAward) / samples - before.next!.toCall;
  return { odds, ev, combos: range.combos.length, chartLabels: range.chartLabels,
    source: `${range.profile.profile.name} opponent model · revision ${range.profile.revision}` };
}

export function reviewPostflop(
  hand: HandRecord, before: Replay, action: HandAction, hero: [Card, Card], board: Card[], references: DecisionReferences,
): Pick<PracticeDecisionReview, 'kind' | 'frequency' | 'alternatives' | 'reference' | 'explanation' | 'facts'> {
  const state = before.final!;
  const legal = before.next!;
  const bb = hand.settings.blinds.bb;
  const fmt = (units: number) => formatBB(units, bb);
  const street = state.phase as Street;
  const live = state.seats.filter((player) => !player.folded);
  const pot = potTotal(state);
  const effective = effectiveStack(state, hand.heroSeat);
  const made = evaluate([...hero, ...board]);
  const last = before.actions.findLast((row) => row.status === 'ok' && row.street === street && (row.action.type === 'bet' || row.action.type === 'raise'));
  const first = before.actions.find((row) => row.status === 'ok' && row.street === street)?.before ?? state;
  const startingPot = potTotal(first);
  const startingEffective = effectiveStack(first, hand.heroSeat);
  const order = Array.from({ length: state.seats.length }, (_, i) => seatAfter(hand.buttonSeat, i + 1, state.seats.length));
  const lastLive = order.findLast((seat) => live.some((player) => player.seat === seat && !player.allIn));
  const position = `${legal.position} · ${live.length === 2 ? 'Heads-up pot' : `${live.length}-way pot`}`;
  const facts = [
    { label: 'Hand on this street', value: made.label },
    { label: 'Board', value: texture(board) },
    { label: 'Position', value: lastLive === hand.heroSeat && live.some((player) => player.seat !== hand.heroSeat && !player.allIn)
      ? `${position} · acts last` : position },
    { label: 'Pot before decision', value: fmt(pot) },
  ];
  if (effective !== null) facts.push({ label: 'Effective stack this street', value: fmt(effective) });
  if (startingEffective !== null && startingPot > 0) {
    facts.push({ label: 'SPR at start of street', value: (startingEffective / startingPot).toFixed(2) });
  }
  if (last?.action.type === 'bet' && last.before && potTotal(last.before) > 0) {
    facts.push({ label: 'Bet faced', value: `${fmt(last.added)} · ${percent(last.added / potTotal(last.before))} pot` });
  }
  if (action.type === 'bet' && action.to !== undefined && pot > 0) {
    facts.push({ label: 'Your bet size', value: `${percent(action.to / pot)} pot` });
  }
  if (action.type === 'raise' && action.to !== undefined && pot + legal.toCall > 0) {
    facts.push({ label: 'Your raise above the call', value: `${percent((action.to - legal.facing) / (pot + legal.toCall))} of pot after matching` });
  }

  let explanation = 'Compare which worse hands can call and which better hands can fold at the chosen size. Use the board and remaining stacks when comparing bets and checks.';
  let reference = 'Postflop decision evidence';
  if (legal.toCall > 0) {
    facts.push({ label: 'Call cost', value: fmt(legal.toCall) });
    const other = live.find((player) => player.seat !== hand.heroSeat);
    const call = replayHand({
      ...hand, board, holeCards: { [hand.heroSeat]: hero },
      actions: [...hand.actions, { seat: hand.heroSeat, type: 'call' }],
    });
    const pots = call.final ? computePots(call.final) : [];
    const contested = pots.length === 1 && pots[0].eligible.includes(hand.heroSeat) && other && pots[0].eligible.includes(other.seat)
      ? pots[0].amount : null;
    if (live.length === 2 && contested && live.every((player) => player.stack !== null)) {
      facts.push({ label: 'Break-even pot share before rake', value: percent(legal.toCall / contested) });
      if (call.final?.phase === 'showdown') {
        const estimate = closingCallEquity(hand, before, hero, board, other!.seat, contested, references);
        explanation = 'A call closes the betting. Its value depends on your equity against the opponent’s range.';
        if (estimate) {
          facts.push({ label: 'Modeled showdown equity', value: percent(estimate.odds) });
          facts.push({ label: 'Modeled call EV vs fold', value: `${estimate.ev > 0 ? '+' : ''}${fmt(estimate.ev)} before rake` });
          if (estimate.chartLabels.length) facts.push({ label: 'Opponent charts', value: estimate.chartLabels.join(' · ') });
          reference = estimate.source;
          explanation = `The call closes the betting. The estimate enumerates every remaining runout against ${estimate.combos} unblocked combos weighted by the likelihood of the opponent’s prior actions under the saved assumptions. Values use chips.`;
        }
      } else {
        explanation = 'The break-even share describes the immediate price in the pot. Future betting can change how much equity you realize.';
      }
    } else {
      explanation = 'Use the call cost and remaining stacks to assess the decision. A multiway pot, a side pot, or an unknown stack can change which chips you are eligible to win.';
    }
  }
  return { kind: 'postflop', frequency: null, alternatives: [], reference, explanation, facts };
}
