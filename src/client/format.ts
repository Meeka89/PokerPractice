import { formatBB } from '../engine/money.ts';
import { effectiveStack, type LegalOptions, type TableState } from '../engine/replay.ts';
import type { GameSettings, HandAction, Units } from '../engine/types.ts';

/** Every amount is shown in big blinds. */
export const fmtFor = (settings: GameSettings) => (u: Units) => formatBB(u, settings.blinds.bb);

export function rawActionText(position: string, a: HandAction, settings: GameSettings): string {
  const amt = a.to !== undefined ? ` to ${formatBB(a.to, settings.blinds.bb)}` : '';
  return `${position} ${a.type}${a.type === 'bet' || a.type === 'raise' ? amt : ''}`;
}

/**
 * Facts to keep visible while deciding: facing action, position, depth, pot, amount to call.
 * `seatNumber` converts the hand's seat to the seat shown at the table, such as a tournament table's physical seat.
 */
export function decisionFacts(state: TableState, legal: LegalOptions, settings: GameSettings, potTotal: Units,
  seatNumber: (seat: number) => number = (seat) => seat) {
  const bb = settings.blinds.bb;
  const amt = (u: Units) => formatBB(u, bb);
  const eff = effectiveStack(state, legal.seat);
  return [
    { label: 'To act', value: `${legal.position} (seat ${seatNumber(legal.seat)})` },
    { label: 'Facing', value: legal.facing > 0 ? (state.phase === 'preflop' && legal.facing === bb ? `${amt(legal.facing)} (big blind)` : `${amt(legal.facing)} bet`) : 'No bet' },
    { label: 'To call', value: legal.toCall > 0 ? `${amt(legal.toCall)}${legal.callIsAllIn ? ' — all-in' : ''}` : 'Nothing' },
    { label: 'Pot', value: amt(potTotal) },
    { label: 'Effective stack', value: eff === null ? 'Unknown (a stack is not recorded)' : amt(eff) },
  ];
}
