import { describe, expect, it } from 'vitest';
import type { DrillAttempt } from '../engine/attempts.ts';
import type { ChartRevision } from '../engine/charts.ts';
import { starterCharts } from '../engine/starterCharts.ts';
import { departureDrillPath, nextReviewCandidates, playableDrillCharts, randomDeparturePath, reviewableDepartures } from './departureReview.ts';

const charts: ChartRevision[] = starterCharts('2026-11-28T00:00:00.000Z').map((chart) => ({ chart, revision: 1, savedAt: '', note: '' }));
const chartId = 'starter-cash-btn-vs-co';
const attempt = (id: string, over: Partial<DrillAttempt> = {}) => ({ id, chartId, archivedAt: null, retryOf: null, ...over }) as DrillAttempt;

describe('departure review helpers', () => {
  it('keeps only unarchived departures whose chart still exists', () => {
    const list = [attempt('a'), attempt('archived', { archivedAt: '2026-11-28' }), attempt('deleted-chart', { chartId: 'gone' })];
    expect(reviewableDepartures(list, charts).map((a) => a.id)).toEqual(['a']);
  });

  it('drops charts whose spot cannot be dealt, consistently across calls', () => {
    const broken: ChartRevision = { ...charts[0], revision: 7, chart: { ...charts[0].chart, id: 'broken', spot: { ...charts[0].chart.spot, heroPosition: 'XX' } } };
    const ids = (list: ChartRevision[]) => playableDrillCharts(list).map((r) => r.chart.id);
    expect(ids([broken, charts[0]])).toEqual([charts[0].chart.id]);
    expect(ids([broken, charts[0]])).toEqual([charts[0].chart.id]); // cached answer
    // A new revision of the same chart is checked again rather than reusing the old answer.
    expect(ids([{ ...broken, revision: 8, chart: charts[0].chart }])).toEqual([charts[0].chart.id]);
  });

  it('skips the hand just played and departures linked to it when picking the next one', () => {
    const list = [attempt('root'), attempt('miss', { retryOf: 'root' }), attempt('other'), attempt('other-miss', { retryOf: 'other' })];
    expect(nextReviewCandidates(list, charts, ['root', null, undefined]).map((a) => a.id)).toEqual(['other', 'other-miss']);
    expect(nextReviewCandidates(list, charts, ['miss']).map((a) => a.id)).toEqual(['root', 'other', 'other-miss']);
    expect(nextReviewCandidates(list, charts, [null])).toHaveLength(4);
  });

  it('builds review paths and returns null when the queue is empty', () => {
    expect(departureDrillPath(attempt('a b'))).toBe(`/drill/${chartId}?attempt=a+b`);
    expect(departureDrillPath(attempt('a'), true)).toBe(`/drill/${chartId}?attempt=a&review=random`);
    expect(randomDeparturePath([])).toBeNull();
    expect(randomDeparturePath([attempt('only')])).toBe(`/drill/${chartId}?attempt=only&review=random`);
  });
});
