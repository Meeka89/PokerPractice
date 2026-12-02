/**
 * Narrowing the drill chart list. The library holds hundreds of charts, so
 * the Drills page filters by chart group, situation, hero position and text,
 * and sorts by where practice is most useful.
 */
import { SCENARIOS, spotLabel, type ChartRevision, type Scenario } from '../engine/charts.ts';
import { preflopOrder } from '../engine/positions.ts';
import { UNITS_PER_BB } from '../engine/types.ts';
import { chartGroupKey } from './chartGroups.ts';

export interface DrillChartRow {
  revision: ChartRevision;
  /** Drill decisions across every revision of the chart. */
  played: number;
  departures: number;
}

/** Pseudo-groups alongside the real game/table/depth groups. */
export const DRILLED = 'drilled';
export const ALL = 'all';

export type DrillSort = 'departures' | 'played' | 'table';

export interface DrillChartFilter {
  /** A chart group key, DRILLED, or ALL. */
  group: string;
  scenario: Scenario | 'all';
  hero: string;
  search: string;
  sort: DrillSort;
}

export const PAGE_SIZE = 30;

/** The group a new player starts on: the default cash game (6-max, 100 BB) when it exists, else the first group. */
export function startingGroup(groups: { key: string; gameType: string; tableSize: number; depth: number }[]): string | null {
  return (groups.find((g) => g.gameType === 'cash' && g.tableSize === 6 && g.depth === 100 * UNITS_PER_BB) ?? groups[0])?.key ?? null;
}

/** Charts already drilled, sorted by departures, when there are any; otherwise the starting group in table order. */
export function defaultDrillFilter(rows: DrillChartRow[], firstGroup: string | null): DrillChartFilter {
  const drilled = rows.some((r) => r.played > 0);
  return { group: drilled ? DRILLED : firstGroup ?? ALL, scenario: 'all', hero: 'all', search: '', sort: drilled ? 'departures' : 'table' };
}

function inGroup(row: DrillChartRow, group: string): boolean {
  if (group === ALL) return true;
  if (group === DRILLED) return row.played > 0;
  return chartGroupKey(row.revision.chart.spot) === group;
}

/** Situations and hero positions present in a group, for the filter menus. */
export function filterChoices(rows: DrillChartRow[], group: string): { scenarios: Scenario[]; heroes: string[] } {
  const inView = rows.filter((r) => inGroup(r, group)).map((r) => r.revision.chart.spot);
  const heroes = [...new Set(inView.map((s) => s.heroPosition))];
  return {
    scenarios: SCENARIOS.filter((s) => inView.some((spot) => spot.scenario === s)),
    heroes: heroes.sort((a, b) => positionRank(a) - positionRank(b) || a.localeCompare(b)),
  };
}

/** Acting order at the largest table, so UTG sorts before BB and heads-up names still sort sensibly. */
function positionRank(position: string): number {
  const at = preflopOrder(10).indexOf(position);
  return at >= 0 ? at : position === 'BTN/SB' ? 7 : 99;
}

/** Chart order within a table: game, size and depth, then hero seat, situation and opponent seat. */
function tableOrder(a: ChartRevision, b: ChartRevision): number {
  const x = a.chart.spot;
  const y = b.chart.spot;
  return x.gameType.localeCompare(y.gameType) || x.tableSize - y.tableSize || x.depth - y.depth ||
    positionRank(x.heroPosition) - positionRank(y.heroPosition) ||
    SCENARIOS.indexOf(x.scenario) - SCENARIOS.indexOf(y.scenario) ||
    positionRank(x.villainPosition ?? '') - positionRank(y.villainPosition ?? '') ||
    a.chart.name.localeCompare(b.chart.name);
}

export function filterDrillCharts(rows: DrillChartRow[], f: DrillChartFilter): DrillChartRow[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = rows.filter((r) => {
    const spot = r.revision.chart.spot;
    if (!inGroup(r, f.group)) return false;
    if (f.scenario !== 'all' && spot.scenario !== f.scenario) return false;
    if (f.hero !== 'all' && spot.heroPosition !== f.hero) return false;
    if (!words.length) return true;
    const text = `${r.revision.chart.name} ${spotLabel(spot)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const by = f.sort === 'departures' ? (r: DrillChartRow) => r.departures : f.sort === 'played' ? (r: DrillChartRow) => r.played : null;
  return matches.sort((a, b) => (by ? by(b) - by(a) : 0) || tableOrder(a.revision, b.revision));
}
