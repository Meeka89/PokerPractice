import { describe, expect, it } from 'vitest';
import type { ChartRevision } from '../engine/charts.ts';
import { headsUpCharts } from '../engine/headsUpCharts.ts';
import { lowStakesCharts } from '../engine/lowStakesCharts.ts';
import { chartGroupKey, groupCharts } from './chartGroups.ts';
import { ALL, defaultDrillFilter, DRILLED, filterChoices, startingGroup, filterDrillCharts, type DrillChartFilter, type DrillChartRow } from './drillChartFilter.ts';

const now = '2026-12-02T00:00:00.000Z';
const charts: ChartRevision[] = [...lowStakesCharts(now), ...headsUpCharts(now)].map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
const rows = (played: Record<string, [number, number]> = {}): DrillChartRow[] =>
  charts.map((revision) => ({ revision, played: played[revision.chart.id]?.[0] ?? 0, departures: played[revision.chart.id]?.[1] ?? 0 }));
const ids = (list: DrillChartRow[]) => list.map((r) => r.revision.chart.id);
const base: DrillChartFilter = { group: ALL, scenario: 'all', hero: 'all', search: '', sort: 'table' };
const cash6 = charts.find((r) => r.chart.spot.gameType === 'cash' && r.chart.spot.tableSize === 6)!;
const cashGroup = chartGroupKey(cash6.chart.spot);

describe('drill chart filter', () => {
  it('starts on drilled charts sorted by departures, or on the first group when nothing is drilled', () => {
    const first = groupCharts(charts)[0].key;
    expect(defaultDrillFilter(rows(), first)).toEqual({ ...base, group: first, sort: 'table' });
    const some = rows({ [cash6.chart.id]: [3, 1] });
    expect(defaultDrillFilter(some, first)).toEqual({ ...base, group: DRILLED, sort: 'departures' });
    expect(defaultDrillFilter([], null).group).toBe(ALL);
  });

  it('starts a new player on cash 6-max at 100 BB rather than the first group in the list', () => {
    const groups = groupCharts(charts);
    expect(groups[0].tableSize).toBe(2); // table order puts heads-up first
    expect(startingGroup(groups)).toBe(cashGroup);
    expect(startingGroup(groups.filter((g) => g.key !== cashGroup))).toBe(groups[0].key);
    expect(startingGroup([])).toBeNull();
  });

  it('limits to one group, and the drilled view keeps only charts with decisions', () => {
    const inGroup = filterDrillCharts(rows(), { ...base, group: cashGroup });
    expect(inGroup.length).toBeGreaterThan(0);
    expect(inGroup.every((r) => chartGroupKey(r.revision.chart.spot) === cashGroup)).toBe(true);
    expect(filterDrillCharts(rows(), { ...base, group: ALL })).toHaveLength(charts.length);
    const played = rows({ [cash6.chart.id]: [2, 0] });
    expect(ids(filterDrillCharts(played, { ...base, group: DRILLED }))).toEqual([cash6.chart.id]);
    expect(filterDrillCharts(rows(), { ...base, group: DRILLED })).toEqual([]);
  });

  it('combines situation, seat, and multi-word search filters', () => {
    const list = filterDrillCharts(rows(), { ...base, group: cashGroup, scenario: 'vs-open', hero: 'BTN', search: 'co open' });
    expect(list.length).toBeGreaterThan(0);
    for (const r of list) {
      expect(r.revision.chart.spot).toMatchObject({ scenario: 'vs-open', heroPosition: 'BTN', villainPosition: 'CO' });
    }
    expect(filterDrillCharts(rows(), { ...base, search: 'no chart has this name' })).toEqual([]);
    // Search ignores case and extra spaces.
    expect(filterDrillCharts(rows(), { ...base, search: '  btn   VS co ' }).length).toBe(filterDrillCharts(rows(), { ...base, search: 'btn vs co' }).length);
  });

  it('offers only the situations and seats present in the chosen group', () => {
    const headsUp = groupCharts(charts).find((g) => g.tableSize === 2)!;
    const { heroes, scenarios } = filterChoices(rows(), headsUp.key);
    expect(heroes.every((h) => headsUp.charts.some((r) => r.chart.spot.heroPosition === h))).toBe(true);
    expect(scenarios.every((s) => headsUp.charts.some((r) => r.chart.spot.scenario === s))).toBe(true);
    const six = filterChoices(rows(), cashGroup).heroes;
    expect(six.indexOf('UTG')).toBeLessThan(six.indexOf('BB')); // acting order, not alphabetical
  });

  it('sorts by departures or hands played, then table order for ties', () => {
    const [a, b, c] = filterDrillCharts(rows(), { ...base, group: cashGroup }).map((r) => r.revision.chart.id);
    const data = rows({ [a]: [10, 1], [b]: [2, 2], [c]: [5, 2] });
    expect(ids(filterDrillCharts(data, { ...base, group: DRILLED, sort: 'departures' }))).toEqual([b, c, a]); // b and c tie on 2: table order
    expect(ids(filterDrillCharts(data, { ...base, group: DRILLED, sort: 'played' }))).toEqual([a, c, b]);
    expect(ids(filterDrillCharts(data, { ...base, group: DRILLED, sort: 'table' }))).toEqual([a, b, c]);
  });

  it('does not reorder or modify the input', () => {
    const input = rows();
    const before = ids(input);
    filterDrillCharts(input, { ...base, sort: 'departures' });
    expect(ids(input)).toEqual(before);
  });
});
