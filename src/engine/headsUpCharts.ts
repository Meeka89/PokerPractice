import { frequenciesFromRanges, makeOption, type Chart, type ChartSpot } from './charts.ts';
import { HEADS_UP_PUSH_FOLD } from './headsUpPushFold.ts';
import { UNITS_PER_BB } from './types.ts';

export const HEADS_UP_STUDY_SOURCES = {
  cash: { title: 'RangeConverter 100 BB heads-up cash charts', url: 'https://rangeconverter.com/downloads/Heads-Up-100bb-Pokerstars-Poker-Charts-No-Limit-Texas-Holdem-Cash' },
  rake: { title: 'SolvePoker heads-up cash solver and rake assumptions', url: 'https://solvepoker.app/nlhe-preflop-charts' },
  equity: { title: 'George Li preflop equity data', url: 'https://georgelipoker.com/data' },
  license: { title: 'Preflop equity data license (CC BY 4.0)', url: 'https://creativecommons.org/licenses/by/4.0/' },
  pushFold: { title: 'HoldemResources on when to use push/fold', url: 'https://www.holdemresources.net/hune' },
};

const CASH_OPEN = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s, 43s, 32s, A2o+, K2o+, Q4o+, Q3o:50, J5o+, J4o:50, T4o+, 95o+, 94o:50, 85o+, 84o:50, 75o+, 74o:50, 65o, 64o:50, 54o:50';
const CASH_3BET = '88+, ATs+, ATo+, KTs+, KQo, KJo:50, QTs+, JTs, A5s-A2s, K7s-K4s:50, Q8s-Q6s:50, J8s:50, T8s:50, 97s:50, 86s:50, 75s:50, 65s:50, 54s:50, A9o-A6o:50, A5o-A2o:75, K8o-K6o:50, Q9o:50, J9o:50';
const CASH_CALL = '77-22, A9s-A6s, K9s-K8s, K7s-K4s:50, K3s-K2s, Q9s, Q8s-Q6s:50, Q5s-Q2s, J9s, J8s:50, J7s-J4s, J3s-J2s:50, T9s, T8s:50, T7s-T4s, 98s, 97s:50, 96s-94s, 87s, 86s:50, 85s-83s, 76s, 75s:50, 74s-73s, 65s:50, 64s, 63s:50, 54s:50, 53s, 43s, A9o-A6o:50, A5o-A2o:25, KJo:50, KTo-K9o, K8o-K6o:50, K5o-K3o, K2o:50, QJo-QTo, Q9o:50, Q8o-Q6o, Q5o-Q4o:50, JTo, J9o:50, J8o-J7o, J6o:50, T9o-T7o, T6o:50, 98o-97o, 96o:50, 87o-86o, 76o, 75o:50, 65o, 54o:50';
const CASH_4BET = 'QQ+, JJ:50, AKs, AKo, AQs:50, AQo:50, AJs:50, ATs:25, A5s-A4s:75, A3s-A2s:25, KQs:50, KJs:25, KTs:25, AJo:25, ATo:25, KQo:25, KJo:25, K9s:25, K8s:25';
const CASH_VS_3BET = 'JJ:50, TT-44, 33-22:50, AQs:50, AJs:50, ATs:75, A9s-A6s, A5s-A4s:25, A3s-A2s:75, KQs:50, KJs:75, KTs:75, K9s-K8s:75, K7s-K5s, K4s-K2s:50, QJs-Q8s, Q7s-Q5s:50, JTs-J8s, J7s:50, T9s-T7s, 98s-97s, 87s-86s, 76s-75s, 65s-64s, 54s, 53s:50, 43s:50, AQo:50, AJo:75, ATo:75, A9o-A8o, A7o-A5o:50, KQo:75, KJo:75, KTo, K9o:50, QJo-QTo, Q9o:50, JTo-J9o, T9o, 98o:50, 87o:50';

const CASH_NOTE = 'Research-based low-stakes cash approximation for a 0.4 BB small blind and no ante. Uses a raise-or-fold button strategy and mixed responses guided by the RangeConverter heads-up charts and SolvePoker rake comparisons. It assumes the listed sizes and does not model the rake of a particular room.';
const PUSH_NOTE = 'Chip EV push/fold equilibrium for a 0.5 BB small blind, 1 BB big blind and 1 BB big-blind ante. Stack depth includes forced posts. BTN/SB can shove or fold; the BB can call or fold. Equity data by George Li, georgelipoker.com (CC BY 4.0), used to solve this ante structure and round mixes to whole percentages.';

export function headsUpCharts(now: string): Chart[] {
  const charts: Chart[] = [];
  function add(
    gameType: ChartSpot['gameType'], depthBB: number, scenario: ChartSpot['scenario'],
    openBB: number | null, threeBetBB: number | null, raiseBB: number | null, raises: string, calls: string,
  ) {
    const units = (bb: number | null) => bb === null ? null : bb * UNITS_PER_BB;
    const heroPosition = scenario === 'vs-open' ? 'BB' : 'BTN/SB';
    const villainPosition = scenario === 'open' ? null : scenario === 'vs-open' ? 'BTN/SB' : 'BB';
    const spot: ChartSpot = {
      gameType, tableSize: 2, depth: depthBB * UNITS_PER_BB, heroPosition, villainPosition, scenario,
      openTo: units(openBB), threeBetTo: units(threeBetBB),
    };
    const options = [makeOption('fold')];
    const ranges: Record<string, string> = {};
    if (calls) {
      options.push(makeOption('call'));
      ranges.call = calls;
    }
    if (raiseBB !== null) {
      const option = makeOption('raise', units(raiseBB));
      options.push(option);
      ranges[option.key] = raises;
    }
    const action = scenario === 'vs-3bet' ? 'vs BB 3-bet' : scenario === 'vs-open'
      ? gameType === 'cash' ? 'vs BTN/SB open' : 'vs BTN/SB shove'
      : gameType === 'cash' ? 'first in' : 'push/fold';
    charts.push({
      id: `starter-hu-${gameType}-${depthBB}-${scenario}`,
      formatVersion: 1,
      name: `Heads-up ${gameType} ${depthBB} BB · ${heroPosition} ${action}`,
      spot,
      provenance: { kind: 'starter', note: gameType === 'cash' ? CASH_NOTE : PUSH_NOTE },
      options,
      frequencies: frequenciesFromRanges(options, ranges),
      createdAt: now,
      updatedAt: now,
    });
  }

  add('cash', 100, 'open', null, null, 2.5, CASH_OPEN, '');
  add('cash', 100, 'vs-open', 2.5, null, 10, CASH_3BET, CASH_CALL);
  add('cash', 100, 'vs-3bet', 2.5, 10, 23, CASH_4BET, CASH_VS_3BET);

  for (const [depth, shoves, calls] of HEADS_UP_PUSH_FOLD) {
    add('tournament', depth, 'open', null, null, depth, shoves, '');
    add('tournament', depth, 'vs-open', depth, null, null, '', calls);
  }
  return charts;
}
