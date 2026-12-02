/** Chart groups: one per game type, table size and stack depth. */
import type { ChartRevision, ChartSpot } from '../engine/charts.ts';
import { formatBB } from '../engine/money.ts';

export type ChartGroup = {
  key: string;
  gameType: ChartSpot['gameType'];
  tableSize: number;
  depth: number;
  charts: ChartRevision[];
};

export function chartGroupKey({ gameType, tableSize, depth }: ChartSpot) {
  return `${gameType}|${tableSize}|${depth}`;
}

export function groupLabel({ gameType, tableSize, depth }: ChartGroup) {
  return `${gameType === 'cash' ? 'Cash' : 'Tournament'} ${tableSize}-max, ${formatBB(depth)}`;
}

export function groupCharts(charts: ChartRevision[]): ChartGroup[] {
  const groups = new Map<string, ChartGroup>();
  for (const r of charts) {
    const { gameType, tableSize, depth } = r.chart.spot;
    const key = chartGroupKey(r.chart.spot);
    const group = groups.get(key) ?? { key, gameType, tableSize, depth, charts: [] };
    group.charts.push(r);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.gameType.localeCompare(b.gameType) || a.tableSize - b.tableSize || a.depth - b.depth);
}
