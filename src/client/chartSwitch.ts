/**
 * Moving between charts from an open chart: each field narrows the group's charts, and any change lands on the
 * closest chart that keeps the rest of the selection, so the player never reaches a dead end.
 */
import { SCENARIOS, countsPlayers, facesAllIn, isMultiwayLine, type Chart, type Scenario } from '../engine/charts.ts';
import { preflopOrder } from '../engine/positions.ts';
import { chartGroupKey, type ChartGroup } from './chartGroups.ts';

export interface SwitchState {
  group: string;
  hero: string;
  scenario: Scenario;
  /** The single opener, 3-bettor or limper; null on first-in and multiway lines. */
  raiser: string | null;
  /** Limpers or callers on a counted multiway line. */
  others: number | null;
  allIn: boolean;
  openTo: number | null;
  threeBetTo: number | null;
}
export type SwitchField = 'group' | 'hero' | 'scenario' | 'raiser' | 'others' | 'allIn';

export function stateOf({ spot }: Chart): SwitchState {
  return {
    group: chartGroupKey(spot), hero: spot.heroPosition, scenario: spot.scenario,
    raiser: spot.scenario === 'open' || isMultiwayLine(spot.scenario) ? null : spot.villainPosition,
    others: countsPlayers(spot.scenario) ? spot.others ?? 1 : null,
    allIn: facesAllIn(spot), openTo: spot.openTo, threeBetTo: spot.threeBetTo,
  };
}

const PRIORITY: SwitchField[] = ['hero', 'scenario', 'raiser', 'others', 'allIn'];

/**
 * The chart in the wanted group that keeps the changed field, then as much of the hero, situation, raiser, count and
 * all-in choice as it can, then the nearest raise sizes.
 */
export function closestChart(groups: ChartGroup[], want: SwitchState, changed: SwitchField, fromTableSize?: number): Chart | null {
  const group = groups.find(({ key }) => key === want.group);
  if (!group) return null;
  let pool = group.charts.map(({ chart }) => chart);
  for (const field of [changed, ...PRIORITY.filter((f) => f !== changed)]) {
    if (field === 'group') continue;
    const same = pool.filter((chart) => stateOf(chart)[field] === want[field]);
    if (same.length) pool = same;
  }
  const order = preflopOrder(group.tableSize);
  // A seat missing at another table size maps to the seat the same distance from the big blind.
  const fromOrder = preflopOrder(fromTableSize ?? group.tableSize);
  const fromEnd = (seats: string[], position: string) => seats.length - 1 - seats.indexOf(position);
  const wantedSeat = fromOrder.includes(want.hero) ? fromEnd(fromOrder, want.hero) : 0;
  const distance = ({ spot }: Chart) => Math.abs((spot.openTo ?? 0) - (want.openTo ?? 0)) + Math.abs((spot.threeBetTo ?? 0) - (want.threeBetTo ?? 0));
  const rank = (chart: Chart) => {
    const s = stateOf(chart);
    return [Math.abs(fromEnd(order, s.hero) - wantedSeat), SCENARIOS.indexOf(s.scenario), order.indexOf(s.raiser ?? ''), s.others ?? 0, Number(s.allIn), distance(chart)];
  };
  return [...pool].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    const i = x.findIndex((value, index) => value !== y[index]);
    return i < 0 ? a.id.localeCompare(b.id) : x[i] - y[i];
  })[0] ?? null;
}

export interface SwitchOptions {
  heroes: string[];
  scenarios: Scenario[];
  raisers: string[];
  others: number[];
  allIn: boolean[];
  /** Charts that share every choice above and differ only in raise sizes. */
  sizes: Chart[];
}

/** The choices available at each step for the current selection. */
export function switchOptions(group: ChartGroup | undefined, state: SwitchState): SwitchOptions {
  const charts = group?.charts.map(({ chart }) => chart) ?? [];
  const order = group ? preflopOrder(group.tableSize) : [];
  const states = charts.map((chart) => ({ chart, s: stateOf(chart) }));
  const forHero = states.filter(({ s }) => s.hero === state.hero);
  const forScenario = forHero.filter(({ s }) => s.scenario === state.scenario);
  const forRaiser = forScenario.filter(({ s }) => s.raiser === state.raiser);
  const forOthers = forRaiser.filter(({ s }) => s.others === state.others);
  const unique = <T,>(values: T[]) => [...new Set(values)];
  return {
    heroes: order.filter((position) => states.some(({ s }) => s.hero === position)),
    scenarios: SCENARIOS.filter((scenario) => forHero.some(({ s }) => s.scenario === scenario)),
    raisers: order.filter((position) => forScenario.some(({ s }) => s.raiser === position)),
    others: unique(forRaiser.flatMap(({ s }) => s.others === null ? [] : [s.others])).sort((a, b) => a - b),
    allIn: unique(forOthers.map(({ s }) => s.allIn)).sort((a, b) => Number(a) - Number(b)),
    sizes: forOthers.filter(({ s }) => s.allIn === state.allIn).map(({ chart }) => chart)
      .sort((a, b) => (a.spot.openTo ?? 0) - (b.spot.openTo ?? 0) || (a.spot.threeBetTo ?? 0) - (b.spot.threeBetTo ?? 0)),
  };
}

/** What the single raiser is called on each line. */
export function raiserLabel(scenario: Scenario): string {
  return scenario === 'vs-open' ? 'Opener' : scenario === 'vs-3bet' ? '3-bettor' : scenario === 'vs-limp' ? 'Limper' : 'Raiser';
}

/* ---------------- Game, players and stack depth ---------------- */

type Game = ChartGroup['gameType'];
export interface TableChoice { game: Game; tableSize: number; depth: number }

export function tableChoiceOf(key: string): TableChoice {
  const [game, tableSize, depth] = key.split('|');
  return { game: game as Game, tableSize: Number(tableSize), depth: Number(depth) };
}

/** The games, table sizes for the game, and depths for the game and table size that have charts. */
export function tableOptions(groups: ChartGroup[], choice: TableChoice) {
  const unique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  return {
    games: [...new Set(groups.map(({ gameType }) => gameType))].sort() as Game[],
    tableSizes: unique(groups.filter(({ gameType }) => gameType === choice.game).map(({ tableSize }) => tableSize)),
    depths: unique(groups.filter(({ gameType, tableSize }) => gameType === choice.game && tableSize === choice.tableSize).map(({ depth }) => depth)),
  };
}

/**
 * The group for a game and table size at the depth nearest the wanted one. Changing the game keeps the closest table
 * size, so switching from a 7-max tournament to cash lands on six-max cash.
 */
export function groupFor(groups: ChartGroup[], want: TableChoice): ChartGroup | null {
  const games = groups.filter(({ gameType }) => gameType === want.game);
  if (!games.length) return null;
  const sizes = [...new Set(games.map(({ tableSize }) => tableSize))];
  const size = sizes.includes(want.tableSize) ? want.tableSize
    : sizes.sort((a, b) => Math.abs(a - want.tableSize) - Math.abs(b - want.tableSize) || b - a)[0];
  return games.filter(({ tableSize }) => tableSize === size)
    .sort((a, b) => Math.abs(a.depth - want.depth) - Math.abs(b.depth - want.depth) || a.depth - b.depth)[0];
}
