import type { ShowdownProbabilities } from './allInEquity.ts';
import { icmEquity } from './icm.ts';
import { formatDollars } from './money.ts';
import { replayHand, type TableState } from './replay.ts';
import { splitPot } from './showdown.ts';
import type { Card, HandRecord } from './types.ts';

export interface TournamentIcmContext {
  players: { seat: number; stack: number }[];
  lineup: number[];
  /** Null while the field and prize schedule can still change. */
  payouts: number[] | null;
}

export interface HeadsUpCall {
  state: TableState;
  pot: number;
  opponent: number;
}

export function isClosingAllIn({ state }: HeadsUpCall): boolean {
  return state.phase === 'showdown' && state.seats.some(({ folded, allIn }) => !folded && allIn);
}

export function tournamentIcmProblem({ players, payouts }: TournamentIcmContext): string | null {
  if (!payouts) return 'Payouts are still open to change during late registration.';
  if (players.length > 9) return 'Exact tournament ICM review covers up to nine players remaining.';
  if (players.length < 2 || players.some(({ stack }) => !Number.isSafeInteger(stack) || stack <= 0)) return 'The remaining stacks are unavailable.';
  if (payouts.length !== players.length || payouts.some((prize) => !Number.isSafeInteger(prize) || prize < 0)) return 'The remaining payouts are unavailable.';
  return null;
}

/** Compare the terminal stacks from replays of folding and calling on the decision street. */
export function tournamentCallIcm(hand: HandRecord, hero: [Card, Card], board: Card[], call: HeadsUpCall,
  probabilities: ShowdownProbabilities, context: TournamentIcmContext) {
  if (tournamentIcmProblem(context) || !isClosingAllIn(call)) return null;
  const { players, payouts, lineup } = context;
  const { heroSeat } = hand;
  const heroIndex = players.findIndex(({ seat }) => seat === lineup[heroSeat - 1]);
  if (heroIndex < 0 || lineup.length !== hand.seats.length || new Set(lineup).size !== lineup.length ||
      hand.seats.some(({ seat, stack }) => !players.some((player) => player.seat === lineup[seat - 1] && player.stack === stack))) return null;
  const fold = replayHand({ ...hand, board, holeCards: { [heroSeat]: hero }, actions: [...hand.actions, { seat: heroSeat, type: 'fold' }] });
  const awards = fold.outcome?.won;
  if (!fold.final || !awards || fold.outcome?.kind !== 'uncontested') return null;

  const total = players.reduce((sum, player) => sum + player.stack, 0);
  const remaining = (state: TableState, won: Record<number, number>) => players.map(({ seat, stack }) => {
    const tableIndex = lineup.indexOf(seat);
    if (tableIndex < 0) return stack;
    return state.seats[tableIndex].stack! + (won[tableIndex + 1] ?? 0);
  });
  const folded = remaining(fold.final, awards);
  const won = remaining(call.state, { [heroSeat]: call.pot });
  const tied = remaining(call.state, splitPot(call.pot, [heroSeat, call.opponent], hand.buttonSeat, hand.settings.tableSize));
  const lost = remaining(call.state, { [call.opponent]: call.pot });
  const scenarios = [folded, won, tied, lost];
  if (scenarios.some((stacks) => stacks.some((stack) => !Number.isSafeInteger(stack) || stack < 0) ||
    stacks.reduce((sum, stack) => sum + stack, 0) !== total || stacks.filter((stack) => stack === 0).length > 1)) return null;
  const [foldEquity, ...callOutcomes] = scenarios.map((stacks) => icmEquity(stacks, payouts!, heroIndex));
  const callEquity = callOutcomes.reduce((sum, equity, index) => sum + equity * probabilities[index], 0);
  return { foldEquity, callEquity, payoutEv: callEquity - foldEquity, callOutcomes, scenarios };
}

export function tournamentIcmFacts(hand: HandRecord, hero: [Card, Card], board: Card[], call: HeadsUpCall,
  probabilities: ShowdownProbabilities | undefined, context: TournamentIcmContext, method?: string) {
  const unavailable = (value: string) => [{ label: 'ICM review unavailable', value }];
  const problem = tournamentIcmProblem(context);
  if (problem) return unavailable(problem);
  if (!probabilities) return unavailable('The saved opponent range assumptions could not support an equity estimate.');
  const result = tournamentCallIcm(hand, hero, board, call, probabilities, context);
  if (!result) return unavailable('The recorded stacks could not be reconciled with the fold and call outcomes.');
  const money = (cents: number) => formatDollars(Math.round(cents));
  const heroPlayer = context.lineup[hand.heroSeat - 1];
  return [
    { label: 'ICM call EV vs fold', value: `${Math.round(result.payoutEv) > 0 ? '+' : ''}${money(result.payoutEv)}` },
    { label: 'Expected prize if you fold', value: money(result.foldEquity) },
    { label: 'Expected prize if you call', value: money(result.callEquity) },
    { label: 'ICM call outcomes', value: ['Win', 'Tie', 'Lose'].map((label, index) =>
      `${label} ${(probabilities[index] * 100).toFixed(1)}% → ${money(result.callOutcomes[index])}`).join(' · ') },
    { label: 'Stacks at start of hand', value: context.players.map(({ seat, stack }) =>
      `${seat === heroPlayer ? 'You' : `Player ${seat}`} ${stack.toLocaleString()} chips`).join(' · ') },
    { label: 'Remaining payouts', value: context.payouts!.map(money).join(' · ') },
    { label: 'ICM assumptions', value: `${method ?? 'Modeled showdown probabilities'}. Malmuth–Harville ICM holds stacks at other tables fixed for this decision.` },
  ];
}
