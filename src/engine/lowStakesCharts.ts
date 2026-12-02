import { chartDefaultAction, frequenciesFromRanges, makeOption, type Chart, type ChartSpot } from './charts.ts';
import { UNITS_PER_BB } from './types.ts';

export const PREFLOP_STUDY_SOURCES = {
  cash: { title: 'How rake changes preflop decisions', url: 'https://blog.gtowizard.com/rake-rakeback-explained-optimize-your-poker-earnings/' },
  tournament: { title: 'Short-stacked tournament play', url: 'https://blog.gtowizard.com/short-stacked-play-in-mtts/' },
  smallThreeBet: { title: 'Defending against small 3-bets', url: 'https://blog.gtowizard.com/defending-against-tiny-three-bets/' },
  shove: { title: 'Choosing between a min-raise and a shove', url: 'https://blog.gtowizard.com/when-to-open-shove-vs-different-player-profiles/' },
  underTen: { title: 'Playing under 10 BB in chip EV', url: 'https://blog.gtowizard.com/playing-under-10bb-part-1-cev/' },
};

type Game = ChartSpot['gameType'];
type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';
type Opening = [hero: Position, size: number, raises: string, calls?: string, jam?: [size: number, hands: string]];
// Each row describes both sides of the same 3-bet size so the drills agree on their bet history.
type Matchup = [
  opener: Position, defender: Position, threeBet: number, raises: string, calls: string,
  fourBet: number, reraises: string, continues: string,
];

const CASH_OPEN: Opening[] = [
  ['UTG', 2.5, '55+, 44-22:50, A5s+, A4s-A2s:50, KTs+, QTs+, JTs, T9s, 98s:50, AJo+, KQo'],
  ['HJ', 2.5, '22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s, 76s:50, ATo+, KJo+, QJo'],
  ['CO', 2.5, '22+, A2s+, K7s+, K6s-K5s:50, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A8o+, A5o:50, KTo+, QTo+, JTo, T9o:50'],
  ['BTN', 2.5, '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s:50, A2o+, K8o+, Q9o+, J9o+, T9o, 98o:50'],
  ['SB', 3, '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s, 54s, A4o+, K9o+, QTo+, JTo, T9o:50'],
];

const CASH_MATCHUPS: Matchup[] = [
  ['UTG', 'HJ', 7.5, 'JJ+, AQs+, AKo, A5s:50, KQs:50', '', 20, 'KK+, AKs, AKo:50', 'QQ-JJ, TT:50, AQs, AKo:50, KQs:50'],
  ['UTG', 'CO', 7.5, 'TT+, AQs+, AKo, A5s:50, KQs:50', '', 20, 'KK+, AKs, AKo:50', 'QQ-TT, AQs, AKo:50, KQs:50'],
  ['UTG', 'BTN', 8, 'TT+, AJs+, AKo, AQo:50, KQs, A5s:50', '99:50, QJs:50, JTs:50', 21, 'KK+, AKs, AKo:50, QQ:50', 'QQ:50, JJ-TT, AQs, AJs:50, AKo:50, KQs'],
  ['UTG', 'SB', 11, 'TT+, AJs+, AKo, AQo:50, KQs:50, A5s:50', '', 24, 'KK+, AKs, AKo:50', 'QQ-TT, AQs, AJs:50, AKo:50, KQs'],
  ['UTG', 'BB', 11, 'QQ+, AKs, AKo, A5s:50, JJ:50, AQs:50', 'JJ:50, TT-55, AQs:50, AJs-A9s, A5s:50, A4s, KQs-KTs, QJs-QTs, JTs, T9s, 98s, 87s:50, AQo, AJo:50, KQo:50', 24, 'KK+, AKs, AKo:50', 'QQ-TT, 99:50, AQs, AJs:50, AKo:50, KQs'],
  ['HJ', 'CO', 7.5, 'TT+, AQs+, AKo, AJs:50, KQs:50, A5s:50, AQo:50', '', 20, 'QQ+, AKs, AKo:50, A5s:50', 'JJ-99, AQs-AJs, AKo:50, KQs'],
  ['HJ', 'BTN', 8, '99+, AJs+, AKo, AQo:50, KQs, KJs:50, A5s:50', '88-77:50, QJs:50, JTs:50', 21, 'QQ+, AKs, AKo, A5s:50', 'JJ-99, 88:50, AQs-AJs, KQs, QJs:50, JTs:50, AQo:50'],
  ['HJ', 'SB', 11, '99+, AJs+, AKo, AQo, KQs, KJs:50, A5s-A4s:50', '', 24, 'QQ+, AKs, AKo, A5s:50', 'JJ-99, 88:50, AQs-AJs, ATs:50, KQs, QJs:50, AQo:50'],
  ['HJ', 'BB', 11, 'QQ+, AKs, AKo, A5s, JJ:50, AQs:50, A4s:50', 'JJ:50, TT-44, AQs:50, AJs-A8s, A7s-A6s:50, A4s:50, A3s-A2s:50, KQs-K9s, QJs-Q9s, JTs-J9s, T9s, 98s, 87s, 76s, AQo-AJo, KQo, KJo:50', 24, 'QQ+, AKs, AKo, A5s:50', 'JJ-99, 88:50, AQs-AJs, ATs:50, KQs, QJs:50, JTs:50, AQo:50'],
  ['CO', 'BTN', 8, 'TT+, AQs+, AKo, A5s, A4s:50, AJs:50, KQs:50, KJs:50, AQo:50, AJo:50, KQo:50', '99-88:50, AJs:50, KQs:50, AJo:50, QJs:50, JTs:50', 20, 'QQ+, AKs, AKo, A5s:50, A4s:50', 'JJ-99, 88:50, AQs-AJs, ATs:50, KQs, KJs:50, QJs, JTs, T9s:50, AQo:50'],
  ['CO', 'SB', 11, '88+, ATs+, AJo+, KQs, KJs:50, QJs:50, A5s-A4s', '', 24, 'QQ+, AKs, AKo, A5s:50', 'JJ-88, 77:50, AQs-ATs, KQs-KJs, QJs, JTs:50, AQo'],
  ['CO', 'BB', 11, 'QQ+, AKs, AKo, A5s-A4s, JJ:50, AQs:50, KTs:50', 'JJ:50, TT-22, AQs:50, AJs-A6s, A3s-A2s, KQs-KJs, KTs:50, K9s-K6s:50, QJs-Q9s, JTs-J9s, T9s-T8s, 98s-97s, 87s-86s, 76s, 65s, 54s:50, AQo-ATo, KQo-KJo, KTo:50, QJo, JTo:50', 24, 'QQ+, AKs, AKo, A5s:50', 'JJ-77, 66:50, AQs-ATs, KQs-KJs, QJs, JTs, T9s:50, AQo'],
  ['BTN', 'SB', 11, '77+, ATs+, AJo+, KJs+, QJs, A5s-A4s, A9s:50, KTs:50, JTs:50, KQo:50', '', 24, 'QQ+, AKs, AKo, JJ:50, A5s:50, A4s:50', 'JJ:50, TT-66, 55:50, AQs-ATs, A9s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s:50, AQo, AJo:50, KQo:50'],
  ['BTN', 'BB', 11, 'QQ+, AKs, AKo, A5s-A3s, JJ:50, AQs:50, K9s:50, Q9s:50, AJo:50, KQo:50', 'JJ:50, TT-22, AQs:50, AJs-A6s, A2s, KQs-KTs, K9s:50, K8s-K5s, QJs-QTs, Q9s:50, Q8s-Q6s, JTs-J8s, T9s-T7s, 98s-96s, 87s-85s, 76s-75s, 65s-64s, 54s, 53s:50, AQo, AJo:50, ATo-A5o, A4o-A2o:50, KQo:50, KJo-K9o, QJo-QTo, JTo-J9o:50, T9o, 98o:50', 24, 'QQ+, AKs, AKo, JJ:50, A5s:50, A4s:50', 'JJ:50, TT-55, AQs-ATs, A9s-A6s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s, 87s, 76s, 65s, AQo, AJo:50, KQo:50'],
  ['SB', 'BB', 9, '99+, AJs+, AKo, AQo, A5s-A3s, KQs, K9s:50, Q9s:50, AJo:50, KQo:50', '88-22, ATs-A6s, A2s, KJs-KTs, K9s:50, K8s-K2s, QJs-QTs, Q9s:50, Q8s-Q5s, JTs-J7s, T9s-T7s, 98s-96s, 87s-85s, 76s-75s, 65s-64s, 54s, 43s:50, AJo:50, ATo-A2o, KQo:50, KJo-K8o, QJo-Q9o, JTo-J9o, T9o, 98o', 22, 'QQ+, AKs, AKo, JJ:50, A5s:50, A4s:50', 'JJ:50, TT-77, 66-55:50, AQs-ATs, A9s-A8s:50, KQs-KTs, QJs-QTs, JTs, T9s:50, 98s:50, AQo, AJo:50, KQo:50'],
];

const MTT_OPEN: Opening[] = [
  ['UTG', 2, '44+, 33-22:50, A5s+, A4s-A2s:50, KTs+, QTs+, JTs, T9s:50, ATo+, KJo+'],
  ['HJ', 2, '22+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s:50, A9o+, KTo+, QJo'],
  ['CO', 2, '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 98s, 87s:50, A5o+, K9o+, QTo+, JTo'],
  ['BTN', 2, '66+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, A8o+, A7o-A2o:50, K8o+, Q9o+, J9o+, T9o, 55-22:75', '', [25, '55-22:25, A5o:25']],
  ['SB', 2.5, '99+, ATs+, AJo+, KQs, KJs, KQo, A5s-A4s:50', '77-22:50, A9s-A6s, A5s-A4s:50, A3s-A2s, KTs-K2s, Q2s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, ATo-A8o:50, A7o-A2o, KJo-K7o, QJo-Q8o, JTo-J8o, T9o-T8o, 98o, 87o:50', [25, '88, 77-22:50, ATo-A8o:50']],
];

const MTT_MATCHUPS: Matchup[] = [
  ['UTG', 'HJ', 5, 'QQ+, AKs, AKo, JJ:50, AQs:50', 'JJ:50, TT-77, AQs:50, AJs, KQs', 25, 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs:50'],
  ['UTG', 'CO', 5, 'QQ+, AKs, AKo, JJ:50, AQs:50, A5s:50', 'JJ:50, TT-66, AQs:50, AJs-ATs, KQs-KJs, QJs, JTs:50', 25, 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs'],
  ['UTG', 'BTN', 5, 'QQ+, AKs, AKo, JJ:50, AQs:50, A5s:50', 'JJ:50, TT-44, AQs:50, AJs-ATs, KQs-KTs, QJs, JTs, T9s, AQo:50', 25, 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs, AQo:50'],
  ['UTG', 'SB', 6, 'QQ+, AKs, AKo, JJ:50, AQs:50, A5s:50', 'JJ:50, TT-66, AQs:50, AJs, KQs', 25, 'QQ+, AKs, AKo', 'JJ-TT, AQs, AJs:50, KQs:50'],
  ['UTG', 'BB', 6, 'QQ+, AKs, AKo, JJ:50, A5s:50', 'JJ:50, TT-22, AQs-A6s, A5s:50, A4s-A2s, KQs-K6s, QJs-Q8s, JTs-J8s, T9s-T8s, 98s-97s, 87s, 76s, 65s, 54s, AQo-ATo, KQo-KTo, QJo-QTo, JTo, T9o:50', 25, 'QQ+, AKs, AKo', 'JJ-TT, 99:50, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'CO', 5, 'QQ+, AKs, AKo, JJ:50, AQs:50, A5s:50', 'JJ:50, TT-55, AQs:50, AJs-ATs, KQs-KJs, QJs, JTs, T9s:50, AQo:50', 25, 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'BTN', 5, 'JJ+, AKs, AKo, AQs:50, AQo:50, A5s:50', 'TT, 99:50, 88-33, AQs:50, AJs-ATs, A9s-A8s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s, AQo:50, KQo:50', 25, 'JJ+, AKs, AKo', 'TT-88, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'SB', 6, 'JJ+, AQs+, AKo, AQo:50, A5s:50', 'TT-66, AJs-ATs, KQs, KJs:50, QJs:50', 25, 'JJ+, AKs, AKo, AQs:50', 'TT-99, AQs:50, AJs, KQs, AQo:50'],
  ['HJ', 'BB', 6, 'JJ+, AKs, AKo, AQs:50, A5s:50, KQs:50', 'TT-22, AQs:50, AJs-A6s, A5s:50, A4s-A2s, KQs:50, KJs-K4s, QJs-Q6s, JTs-J7s, T9s-T7s, 98s-96s, 87s-86s, 76s-75s, 65s, 54s, AQo-A9o, KQo-K9o, QJo-Q9o, JTo-J9o, T9o, 98o:50', 25, 'JJ+, AKs, AKo, AQs:50', 'TT-88, AQs:50, AJs-ATs, KQs, AQo'],
  ['CO', 'BTN', 5, 'JJ+, AQs+, AKo, AQo:50, KQs:50, A5s:50', 'TT-77:50, 66-33, AJs-ATs, A9s-A8s:50, A4s:50, KQs:50, KJs-KTs, QJs-QTs, JTs, T9s, 98s, 87s:50, AQo:50, AJo:50, KQo:50', 25, 'JJ+, AQs+, AKo, AQo:50, A5s:50', 'TT-88, AJs-ATs, KQs-KJs, QJs, JTs:50, AQo:50'],
  ['CO', 'SB', 6, 'TT+, AQs+, AKo, AQo:50, AJs:50, A5s:50, KQs:50', '99-66:50, AJs:50, ATs, KQs:50, KJs, QJs, JTs:50', 25, 'TT+, AQs+, AKo, AQo:50', '99-77, AJs-ATs, KQs-KJs, QJs, JTs:50, AQo:50'],
  ['CO', 'BB', 6, 'JJ+, AQs+, AKo, TT:50, AQo:50, A5s:50, KQs:50', 'TT:50, 99-77:50, 66-22, AJs-A6s, A5s:50, A4s-A2s, KQs:50, KJs-K3s, QJs-Q4s, JTs-J6s, T9s-T6s, 98s-95s, 87s-85s, 76s-75s, 65s-64s, 54s, 43s:50, AJo:50, ATo-A7o, KQo-K7o, QJo-Q9o, JTo-J8o, T9o-T8o, 98o, 87o:50', 25, 'TT+, AQs+, AKo, AQo:50, A5s:50', '99-77, AJs-ATs, KQs-KJs, QJs, JTs, T9s:50, AQo:50, AJo:50'],
  ['BTN', 'SB', 6, 'JJ+, AQs+, AKo, TT:50, A5s-A4s:50, KQs:50', '77-55:50, A9s-A6s:50, A3s-A2s:50, KQs:50, KJs-KTs, QJs-QTs, JTs, T9s:50, KQo:50', 25, 'TT+, AQs+, AKo, AQo, A5s:50', '99-77, 66:50, AJs-ATs, A9s:50, KQs-KJs, QJs, JTs, T9s:50, AJo:50, KQo:50'],
  ['BTN', 'BB', 6, 'JJ+, AQs+, AKo, TT:50, A5s-A4s:50, KQs:50', '77-22, A9s-A6s, A5s-A4s:50, A3s-A2s, KQs:50, KJs-K2s, Q2s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, ATo:50, A9o-A2o, K5o+, Q8o+, J8o+, T8o+, 98o, 87o', 25, 'TT+, AQs+, AKo, AQo, A5s:50, A4s:50', '99-66, 55:50, AJs-ATs, A9s-A8s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s, 87s:50, AJo:50, KQo:50'],
  ['SB', 'BB', 5.5, 'JJ+, AQs+, AKo, TT:50, A5s-A4s:50, KQs:50', '77-22, A9s-A6s, A5s-A4s:50, A3s-A2s, KQs:50, KJs-K2s, Q2s+, J4s+, T5s+, 95s+, 85s+, 74s+, 64s+, 53s+, 43s, ATo:50, A9o-A2o, KQo:50, KJo-K4o, Q7o+, J7o+, T7o+, 97o+, 87o, 76o', 25, 'JJ+, AQs+, AKo, AQo, A5s:50, A4s:50', 'TT-99, ATs, KQs-KJs, KQo:50'],
];

// Tournament rows above use a smaller 3-bet. These hands use the separate shove option.
const MTT_JAMS: Partial<Record<string, [shoves: string, calls: string]>> = {
  'hj-btn': ['99:50, AJo:50', 'QQ+, AKs, AKo, JJ:50'],
  'co-btn': ['TT-77:50, AJo:50', 'JJ+, AQs+, AKo'],
  'co-sb': ['99-66:50, AJo:50, ATo:50, AQo:50, A9s:50', 'TT+, AQs+, AKo'],
  'co-bb': ['99-77:50, AJo:50, AQo:50', 'TT+, AQs+, AKo'],
  'btn-sb': ['TT:50, 99-88, 77-55:50, AJs-ATs, AQo-AJo, ATo:50, KQo:50', '99+, AJs+, AQo+'],
  'btn-bb': ['TT:50, 99-88, AJs-ATs, AQo-AJo, ATo:50', '99+, AJs+, AQo+'],
  'sb-bb': ['TT:50, 99-88, AJs-ATs, AQo-AJo, ATo:50, KQo:50', '88+, ATs+, AJo+, KQs'],
};

export function makeStudyChart(game: Game, depth: number, name: string, key: string, spot: Partial<ChartSpot> & Pick<ChartSpot, 'heroPosition'>,
  moves: { size?: number; hands: string }[], now: string, note = ''): Chart {
  const context = game === 'cash'
    ? 'Cash study baseline for microstakes with substantial postflop rake and no flop, no drop. Uses the 0.4 BB small blind preset. Adjust for your room’s rake and an opponent’s demonstrated range.'
    : 'Tournament chip-EV study baseline with a 0.5 BB small blind and a 1 BB big-blind ante. Use away from significant payout pressure.';
  const chartSpot: ChartSpot = { gameType: game, tableSize: 6, depth: depth * UNITS_PER_BB, scenario: 'open', villainPosition: null,
    openTo: null, threeBetTo: null, ...spot };
  const options = [makeOption(chartDefaultAction(chartSpot))];
  const ranges: Record<string, string> = {};
  for (const { size, hands } of moves) {
    if (!hands) continue;
    const option = size === undefined ? makeOption('call') : makeOption('raise', Math.round(size * UNITS_PER_BB));
    options.push(option);
    ranges[option.key] = hands;
  }
  return {
    id: `starter-${game === 'cash' ? 'cash' : 'mtt'}-${key}`,
    name, formatVersion: 1,
    spot: chartSpot,
    provenance: { kind: 'starter', note: [context, 'Original simplified ranges informed by the study sources. Frequencies are illustrative, not solver output.', note].filter(Boolean).join(' ') },
    options, frequencies: frequenciesFromRanges(options, ranges), createdAt: now, updatedAt: now,
  };
}

function primaryCharts(game: Game, depth: number, openings: Opening[], matchups: Matchup[], now: string): Chart[] {
  const opens = openings.map(([heroPosition, size, raises, calls = '', jam]) => makeStudyChart(game, depth,
    heroPosition === 'SB' ? 'SB first in' : `${heroPosition} open`, `${heroPosition.toLowerCase()}-open`, { heroPosition },
    [{ hands: calls }, { size, hands: raises }, ...(jam ? [{ size: jam[0], hands: jam[1] }] : [])], now));
  const responses = matchups.flatMap(([opener, defender, threeBet, raises, calls, fourBet, reraises, continues]) => {
    const openTo = openings.find(([position]) => position === opener)![1] * UNITS_PER_BB;
    const [jams, callShove] = (game === 'tournament' && MTT_JAMS[`${opener}-${defender}`.toLowerCase()]) || ['', ''];
    const jamSize = defender === 'BB' ? depth - 1 : depth;
    return [
      makeStudyChart(game, depth, `${defender} vs ${opener} open`, `${defender}-vs-${opener}`.toLowerCase(),
        { heroPosition: defender, villainPosition: opener, scenario: 'vs-open', openTo },
        [{ hands: calls }, { size: threeBet, hands: raises }, { size: jamSize, hands: jams }], now),
      makeStudyChart(game, depth, `${opener} open vs ${defender} 3-bet`, `${opener}-vs-${defender}-3bet`.toLowerCase(),
        { heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet', openTo, threeBetTo: threeBet * UNITS_PER_BB },
        [{ hands: continues }, { size: fourBet, hands: reraises }], now),
      ...(callShove ? [makeStudyChart(game, depth, `${opener} open vs ${defender} 3-bet shove`, `${opener}-vs-${defender}-3bet-jam`.toLowerCase(),
        { heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet', openTo, threeBetTo: jamSize * UNITS_PER_BB },
        [{ hands: callShove }], now)] : []),
    ];
  });
  return [...opens, ...responses];
}

export function lowStakesCharts(now: string): Chart[] {
  return [
    ...primaryCharts('cash', 100, CASH_OPEN, CASH_MATCHUPS, now),
    ...primaryCharts('tournament', 25, MTT_OPEN, MTT_MATCHUPS, now),
    ...hyperCharts(now),
  ];
}

function hyperCharts(now: string): Chart[] {
  const opens: [depth: number, hero: Position, jams: string, minRaises: string, limps?: string][] = [
    [10, 'BTN', '22+, A2s+, A2o+, K7s+, KTo+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s', ''],
    [10, 'SB', '22+, A2s+, A2o+, K2s+, K5o+, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 86s+, 76s, 65s, 54s', ''],
    [15, 'BTN', '66-22, A7o-A2o, A5s-A2s, JTs:50, T9s:50', '77+, A6s+, A8o+, K4s+, K9o+, Q7s+, Q9o+, J8s-J9s, JTs:50, J9o+, T8s, T9s:50, T9o, 97s+, 87s, 76s'],
    [15, 'SB', '77-22, A8o-A2o, A4s-A2s, K9o-K7o, K7s-K5s:50', '88+, A9s+, A9o+, KTs+, KTo+, QTs+, QJo, JTs', 'A8s-A5s, K9s-K8s, K7s-K5s:50, K4s-K2s, K6o-K5o, Q9s-Q4s, QTo-Q8o, J9s-J6s, JTo-J8o, T9s-T6s, T9o, 96s+, 85s+, 75s+, 64s+, 54s, 43s'],
  ];
  const shoveCalls: [depth: number, opener: Position, hero: Position, calls: string][] = [
    [10, 'BTN', 'SB', '66+, A9s+, ATo+, KQs'],
    [10, 'BTN', 'BB', '44+, A7s+, A9o+, KTs+, KQo, QJs'],
    [10, 'SB', 'BB', '22+, A2s+, A5o+, K8s+, KTo+, QTs+, QJo, JTs'],
    [15, 'BTN', 'BB', '55+, A8s+, ATo+, KJs+, KQo'],
    [15, 'SB', 'BB', '44+, A6s+, A9o+, KTs+, KQo, QJs'],
    [25, 'BTN', 'BB', '77+, AJs+, AQo+'],
    [25, 'SB', 'BB', '66+, A9s+, AJo+, KQs'],
  ];
  const minRaiseDefense: [depth: number, opener: Position, hero: Position, openSize: number, jams: string, calls: string][] = [
    [10, 'BTN', 'BB', 2, '44+, A8s+, ATo+, KJs+, KQo, A5s:50', '33-22, A7s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K7o, Q5s+, Q9o+, J6s+, J9o+, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s'],
    [15, 'BTN', 'SB', 2, '66+, A8s+, ATo+, KTs+, KQo, QJs, A5s:50', '55-44:50'],
    [15, 'BTN', 'BB', 2, '55+, A9s+, ATo+, KJs+, KQo, A5s:50', '44-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K6o, Q4s+, Q8o+, J5s+, J8o+, T6s+, T8o+, 96s+, 85s+, 75s+, 64s+, 54s, 98o, 87o'],
    [15, 'SB', 'BB', 2.5, '66+, A9s+, ATo+, KJs+, KQo, A5s:50', '55-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K6o, Q5s+, Q8o+, J6s+, J8o+, T6s+, T8o+, 96s+, 85s+, 75s+, 64s+, 54s, 98o, 87o'],
  ];
  return [
    ...opens.map(([depth, heroPosition, jams, minRaises, limps = '']) => makeStudyChart('tournament', depth,
      `${heroPosition} first in`, `${depth}-${heroPosition}-open`.toLowerCase(), { heroPosition },
      [{ hands: limps }, { size: heroPosition === 'SB' ? 2.5 : 2, hands: minRaises }, { size: depth, hands: jams }], now)),
    ...shoveCalls.map(([depth, villainPosition, heroPosition, calls]) => makeStudyChart('tournament', depth,
      `${heroPosition} vs ${villainPosition} shove`, `${depth}-${heroPosition}-vs-${villainPosition}-jam`.toLowerCase(),
      { heroPosition, villainPosition, scenario: 'vs-open', openTo: depth * UNITS_PER_BB }, [{ hands: calls }], now)),
    ...minRaiseDefense.map(([depth, villainPosition, heroPosition, size, jams, calls]) => makeStudyChart('tournament', depth,
      `${heroPosition} vs ${villainPosition} open`, `${depth}-${heroPosition}-vs-${villainPosition}`.toLowerCase(),
      { heroPosition, villainPosition, scenario: 'vs-open', openTo: size * UNITS_PER_BB },
      [{ hands: calls }, { size: heroPosition === 'BB' ? depth - 1 : depth, hands: jams }], now)),
  ];
}
