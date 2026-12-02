/**
 * Who wins a finished hand: the uncontested winner, or each pot at showdown
 * (side pots and split pots included), plus each seat's net result.
 */
import { evaluate, type HandValue } from './evaluator.ts';
import { seatAfter } from './positions.ts';
import { computePots, potTotal, type Pot, type TableState } from './replay.ts';
import type { HandRecord, Units } from './types.ts';

export interface PotAward extends Pot {
  winners: number[];
  /** Units each winner receives from this pot. */
  shares: Record<number, Units>;
}

export interface HandOutcome {
  kind: 'uncontested' | 'showdown';
  pots: PotAward[];
  /** Hands shown at showdown, by seat. */
  hands: Record<number, HandValue>;
  /** Units won per seat; null when the showdown cannot be resolved. */
  won: Record<number, Units> | null;
  /** Won minus everything the seat put in (blinds, antes, bets); null when unresolved. */
  net: Record<number, Units> | null;
  /** Why the winner is unknown (missing cards), or null. */
  unresolved: string | null;
}

/** Chips each seat put into the pot, including a big-blind ante. */
export function contributions(state: TableState, hand: HandRecord): Record<number, Units> {
  const bbAnte = hand.settings.blinds.anteType === 'bb';
  return Object.fromEntries(state.seats.map((s) => [s.seat, s.total + (bbAnte ? s.ante : 0)]));
}

/** Splits `amount` among winners; odd units go to the first winners clockwise from the button. */
export function splitPot(amount: Units, winners: number[], buttonSeat: number, size: number): Record<number, Units> {
  const order = Array.from({ length: size }, (_, i) => seatAfter(buttonSeat, i + 1, size)).filter((s) => winners.includes(s));
  const base = Math.floor(amount / order.length);
  let odd = amount - base * order.length;
  return Object.fromEntries(order.map((s) => [s, base + (odd-- > 0 ? 1 : 0)]));
}

export function resolveOutcome(hand: HandRecord, state: TableState): HandOutcome | null {
  if (state.phase !== 'complete' && state.phase !== 'showdown') return null;
  const put = contributions(state, hand);
  const netOf = (won: Record<number, Units>) => Object.fromEntries(state.seats.map((s) => [s.seat, (won[s.seat] ?? 0) - put[s.seat]]));

  if (state.phase === 'complete' && state.winner !== null) {
    const total = potTotal(state);
    const won = { [state.winner]: total };
    const pots = [{ amount: total, eligible: [state.winner], winners: [state.winner], shares: won }];
    return { kind: 'uncontested', pots, hands: {}, won, net: netOf(won), unresolved: null };
  }

  const live = state.seats.filter((s) => !s.folded).map((s) => s.seat);
  const board = hand.board.slice(0, 5);
  const pots = computePots(state);
  const missing: string[] = [];
  if (board.length < 5 || board.some((c) => c === null)) missing.push('the full board');
  const hands: Record<number, HandValue> = {};
  for (const seat of live) {
    const cards = hand.holeCards[String(seat)];
    if (!cards || cards.some((c) => c === null)) missing.push(`seat ${seat}'s cards`);
    else if (!missing.includes('the full board')) hands[seat] = evaluate([...(cards as string[]), ...(board as string[])]);
  }
  if (missing.length) {
    return { kind: 'showdown', pots: pots.map((p) => ({ ...p, winners: [], shares: {} })), hands, won: null, net: null, unresolved: `Winner unknown: ${missing.join(' and ')} not recorded` };
  }
  const won: Record<number, Units> = {};
  const awards = pots.map((p) => {
    const best = Math.max(...p.eligible.map((s) => hands[s].score));
    const winners = p.eligible.filter((s) => hands[s].score === best);
    const shares = splitPot(p.amount, winners, hand.buttonSeat, hand.settings.tableSize);
    for (const [s, v] of Object.entries(shares)) won[Number(s)] = (won[Number(s)] ?? 0) + v;
    return { ...p, winners, shares };
  });
  return { kind: 'showdown', pots: awards, hands, won, net: netOf(won), unresolved: null };
}

/** One line such as "BTN wins 23.5 BB with Two pair, kings and sevens". */
export function outcomeSummary(o: HandOutcome, positions: Record<number, string>, fmt: (u: Units) => string): string {
  if (o.unresolved) return `Showdown — ${o.unresolved.toLowerCase()}`;
  return o.pots.map((p, i) => {
    const pot = o.pots.length > 1 ? (i === 0 ? ' the main pot' : ` side pot ${i}`) : '';
    const who = p.winners.map((s) => positions[s]).join(' and ');
    const verb = p.winners.length > 1 ? `split${pot || ''} ${fmt(p.amount)}` : `wins${pot} ${fmt(p.amount)}`;
    const how = o.kind === 'showdown' ? ` with ${o.hands[p.winners[0]].label}` : ' uncontested';
    return `${who} ${verb}${how}`;
  }).join('; ');
}
