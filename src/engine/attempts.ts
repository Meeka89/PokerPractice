/**
 * Drill results. A departure from the chart is stored as a full attempt; a
 * supported action only increments a per-spot count, so observed rates stay
 * complete without keeping a record for every routine fold.
 */
import type { ChartProvenance, ChartSpot, ChosenAction, Grade } from './charts.ts';
import type { HandClass } from './range.ts';
import type { Card } from './types.ts';

export type DealMode = 'all' | 'mixed' | 'selected' | 'retry';

export interface DrillResultInput {
  chartId: string;
  /** The chart revision the player was shown; grading always uses it. */
  chartRevision: number;
  cards: [Card, Card];
  action: ChosenAction;
  seed: number | null;
  dealMode: DealMode;
  /** Attempt this was a retry of, if any. */
  retryOf: string | null;
}

export interface DrillAttempt {
  id: string;
  createdAt: string;
  archivedAt: string | null;
  chartId: string;
  chartRevision: number;
  chartName: string;
  spot: ChartSpot;
  provenance: ChartProvenance;
  cards: [Card, Card];
  handClass: HandClass;
  action: ChosenAction;
  /** Snapshot of the grade, including every option's frequency at that revision. */
  grade: Grade;
  seed: number | null;
  dealMode: DealMode;
  retryOf: string | null;
}

export interface DrillResult {
  grade: Grade;
  stored: 'attempt' | 'count';
  attemptId: string | null;
  /** Departures for this hand that a supported retry moved to the archive. */
  reviewedAttemptIds: string[];
}

export interface DrillCount {
  chartId: string;
  chartRevision: number;
  handClass: HandClass;
  actionKey: string;
  count: number;
  lastAt: string;
}

export interface DrillProgress {
  chartId: string;
  chartRevision: number;
  chartName: string;
  spot: ChartSpot;
  supported: number;
  actionDepartures: number;
  sizingDepartures: number;
}
