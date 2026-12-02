import { chartDefaultAction, frequenciesFromRanges, makeOption, type Chart, type ChartSpot } from './charts.ts';
import { HEADS_UP_TOURNAMENT_CALLS } from './headsUpTournamentCalls.ts';
import { HEADS_UP_CONTINUE, HEADS_UP_TOURNAMENT_RANGES } from './headsUpTournamentRanges.ts';
import { formatBB } from './money.ts';
import { remainingCalls } from './range.ts';
import { UNITS_PER_BB } from './types.ts';

export const HEADS_UP_TOURNAMENT_SOURCES = [
  { title: 'GTO Wizard heads-up limp and isolation strategies', url: 'https://blog.gtowizard.com/isolating_limpers_in_short_stack_hu/' },
  { title: 'GTO Wizard tournament heads-up study drills', url: 'https://blog.gtowizard.com/how-to-improve-your-heads-up-game/' },
  { title: 'PokerData heads-up tournament solve sizes and ante', url: 'https://pokerdata.io/ranges/heads-up-push-fold-ranges' },
];

const NOTE = 'Heads-up chip EV study approximation with a 0.5 BB small blind and a 1 BB big-blind ante. The mixed limp, raise and shove ranges adapt published heads-up studies that use other antes. Sizes and frequencies are simplified for practice.';

export function headsUpTournamentCharts(now: string): Chart[] {
  const charts: Chart[] = [];
  for (const { depth, open, iso, threeBet, limpReraise, fourBet } of HEADS_UP_TOURNAMENT_RANGES) {
    const [openJamCalls, isoJamCalls, threeBetJamCalls] = HEADS_UP_TOURNAMENT_CALLS[depth];
    const add = (
      id: string, name: string, scenario: ChartSpot['scenario'], openSize: number | null, raiseFaced: number | null,
      raises: [number, string][], calls?: string, facingJamPrice?: number,
    ) => {
      const isBB = scenario === 'vs-limp' || scenario === 'vs-open';
      const toUnits = (bb: number | null) => bb === null ? null : bb * UNITS_PER_BB;
      const spot: ChartSpot = {
        tableSize: 2, gameType: 'tournament', depth: depth * UNITS_PER_BB, scenario,
        heroPosition: isBB ? 'BB' : 'BTN/SB',
        villainPosition: scenario === 'open' ? null : isBB ? 'BTN/SB' : 'BB',
        openTo: toUnits(openSize), threeBetTo: toUnits(raiseFaced),
      };
      const options = [makeOption(chartDefaultAction(spot))];
      const ranges: Record<string, string> = {};
      if (calls !== undefined) {
        options.push(makeOption('call'));
        ranges.call = calls;
      }
      for (const [size, range] of raises) {
        const option = makeOption('raise', toUnits(size));
        options.push(option);
        ranges[option.key] = range;
      }
      const finalPot = 2 * depth - 1;
      const note = facingJamPrice === undefined ? NOTE
        : `${NOTE} Call ${formatBB(facingJamPrice * UNITS_PER_BB)} for a ${formatBB(finalPot * UNITS_PER_BB)} final pot. The call range uses blocker-weighted equity including ties against this library’s corresponding shove range. Equity data by George Li, georgelipoker.com (CC BY 4.0).`;
      charts.push({
        id: `starter-hu-tournament-${depth}-${id}`, formatVersion: 1,
        name: `Heads-up tournament ${depth} BB · ${spot.heroPosition} ${name}`, spot,
        provenance: { kind: 'starter', note }, options,
        frequencies: frequenciesFromRanges(options, ranges), createdAt: now, updatedAt: now,
      });
    };

    add('open', 'first in', 'open', null, null,
      [[open.size, open.raise], [depth, open.jam]], remainingCalls(HEADS_UP_CONTINUE.open, open.raise, open.jam));
    add('vs-limp', 'vs BTN/SB limp', 'vs-limp', null, null, [[iso.size, iso.raise], [depth - 1, iso.jam]]);
    add('vs-open', 'vs BTN/SB min-raise', 'vs-open', open.size, null,
      [[threeBet.size, threeBet.raise], [depth - 1, threeBet.jam]], remainingCalls(HEADS_UP_CONTINUE['vs-open'], threeBet.raise, threeBet.jam));
    add('vs-open-jam', 'vs BTN/SB shove', 'vs-open', depth, null, [], openJamCalls, depth - 2);
    add('vs-iso', 'vs BB iso-raise', 'vs-iso', null, iso.size,
      [[depth, limpReraise]], remainingCalls(HEADS_UP_CONTINUE['vs-iso'], limpReraise));
    add('vs-iso-jam', 'vs BB iso shove', 'vs-iso', null, depth - 1, [], isoJamCalls, depth - 2);
    add('vs-3bet', 'vs BB 3-bet', 'vs-3bet', open.size, threeBet.size,
      [[depth, fourBet]], remainingCalls(HEADS_UP_CONTINUE['vs-3bet'], fourBet));
    add('vs-3bet-jam', 'vs BB 3-bet shove', 'vs-3bet', open.size, depth - 1, [], threeBetJamCalls, depth - 3);
  }
  return charts;
}
