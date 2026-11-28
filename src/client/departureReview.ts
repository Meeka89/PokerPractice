import type { DrillAttempt } from '../engine/attempts.ts';
import type { ChartRevision } from '../engine/charts.ts';
import { buildDrillHand } from '../engine/drill.ts';

export function playableDrillCharts(charts: ChartRevision[]): ChartRevision[] {
  return charts.filter(({ chart }) => {
    try {
      buildDrillHand(chart.spot, ['As', 'Kd']);
      return true;
    } catch {
      return false;
    }
  });
}

export function departureDrillPath(attempt: DrillAttempt, random = false): string {
  const params = new URLSearchParams({ attempt: attempt.id });
  if (random) params.set('review', 'random');
  return `/drill/${attempt.chartId}?${params}`;
}

export function reviewableDepartures(attempts: DrillAttempt[], charts: ChartRevision[]): DrillAttempt[] {
  const ids = new Set(charts.map(({ chart }) => chart.id));
  return attempts.filter((attempt) => !attempt.archivedAt && ids.has(attempt.chartId));
}

export function randomDeparturePath(pending: DrillAttempt[]): string | null {
  const pick = pending[Math.floor(Math.random() * pending.length)];
  return pick ? departureDrillPath(pick, true) : null;
}
