import type { DrillAttempt } from '../engine/attempts.ts';
import type { ChartRevision } from '../engine/charts.ts';
import { buildDrillHand } from '../engine/drill.ts';

// A chart revision never changes once saved, so whether its spot can be dealt is cached per revision.
const playable = new Map<string, boolean>();

function isPlayable({ chart, revision }: ChartRevision): boolean {
  const key = `${chart.id}:${revision}`;
  let ok = playable.get(key);
  if (ok === undefined) {
    try {
      buildDrillHand(chart.spot, ['As', 'Kd']);
      ok = true;
    } catch {
      ok = false;
    }
    playable.set(key, ok);
  }
  return ok;
}

export function playableDrillCharts(charts: ChartRevision[]): ChartRevision[] {
  return charts.filter(isPlayable);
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

/**
 * Departures to offer next in a random review, skipping the hand just played:
 * the attempts in `current` and any departure linked to one of them.
 */
export function nextReviewCandidates(attempts: DrillAttempt[], charts: ChartRevision[], current: (string | null | undefined)[]): DrillAttempt[] {
  const skip = new Set(current.filter((id): id is string => !!id));
  return reviewableDepartures(attempts, playableDrillCharts(charts))
    .filter((a) => !skip.has(a.id) && !(a.retryOf && skip.has(a.retryOf)));
}

export function randomDeparturePath(pending: DrillAttempt[]): string | null {
  const pick = pending[Math.floor(Math.random() * pending.length)];
  return pick ? departureDrillPath(pick, true) : null;
}
