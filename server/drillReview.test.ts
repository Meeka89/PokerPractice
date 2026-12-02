/** Edge cases for drill retries, the review archive, and drill progress. */
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DrillResultInput } from '../src/engine/attempts.ts';
import { actionKind, mixFromKeys, referenceMix, spotTrends } from '../src/engine/trends.ts';
import { InvalidDrillError, NotFoundError, Store } from './db.ts';
import { createApp } from './main.ts';

const fold = { kind: 'fold' as const, to: null };
const call = { kind: 'call' as const, to: null };
// BTN vs CO starter: AJo mixes call 50% and 3-bet to 8 BB 50%; it never folds.
const drill = (over: Partial<DrillResultInput> = {}): DrillResultInput => ({
  chartId: 'starter-cash-btn-vs-co', chartRevision: 1, cards: ['Ah', 'Jd'], action: call, seed: 1, dealMode: 'all', retryOf: null, ...over,
});
const retryOf = (id: string, over: Partial<DrillResultInput> = {}) => drill({ dealMode: 'retry', retryOf: id, ...over });

let store: Store;
beforeEach(() => {
  store = new Store(':memory:');
});
afterEach(() => store.close());

const archived = (...ids: string[]) => ids.map((id) => store.getAttempt(id)?.archivedAt !== null);

describe('retry chains', () => {
  it('a supported retry of a missed retry archives the original and every missed retry of that hand', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    store.recordDrillResult(retryOf('root', { action: fold }), 'miss-1');
    // Retry launched from the missed retry's own history row (links to the child, not the root).
    store.recordDrillResult(retryOf('miss-1', { action: fold }), 'miss-2');
    expect(archived('root', 'miss-1', 'miss-2')).toEqual([false, false, false]);

    const res = store.recordDrillResult(retryOf('miss-2'), 'ok');
    expect(res).toMatchObject({ stored: 'count', reviewedAttemptIds: ['miss-1', 'miss-2', 'root'] });
    expect(archived('root', 'miss-1', 'miss-2')).toEqual([true, true, true]);
  });

  it('leaves unlinked departures with the same cards, and already-archived ones, untouched', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    store.recordDrillResult(drill({ action: fold }), 'same-cards-unlinked');
    const before = store.setAttemptArchived('root', true)!.archivedAt;
    store.recordDrillResult(retryOf('root', { action: fold }), 'miss');

    expect(store.recordDrillResult(retryOf('root'), 'ok').reviewedAttemptIds).toEqual(['miss']);
    expect(store.getAttempt('root')?.archivedAt).toBe(before); // original timestamp kept
    expect(archived('same-cards-unlinked')).toEqual([false]);
  });

  it('a restored departure can be resolved again by another supported retry', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    store.recordDrillResult(retryOf('root'), 'ok-1');
    store.setAttemptArchived('root', false);
    expect(store.recordDrillResult(retryOf('root'), 'ok-2').reviewedAttemptIds).toEqual(['root']);
  });

  it('a missed retry is stored as a new departure linked to the original and is counted in progress', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    const miss = store.recordDrillResult(retryOf('root', { action: { kind: 'raise', to: 1000 } }), 'miss');
    expect(miss).toMatchObject({ stored: 'attempt', attemptId: 'miss', reviewedAttemptIds: [], grade: { departure: 'sizing' } });
    expect(store.getAttempt('miss')?.retryOf).toBe('root');
    expect(store.drillProgress()).toMatchObject([{ supported: 0, actionDepartures: 1, sizingDepartures: 1 }]);
  });

  it('accepts the saved cards in either order', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    expect(store.recordDrillResult(retryOf('root', { cards: ['Jd', 'Ah'] }), 'ok').reviewedAttemptIds).toEqual(['root']);
  });

  it('rejects retries that do not match their saved departure', () => {
    store.recordDrillResult(drill({ action: fold }), 'root');
    const cases: [string, DrillResultInput][] = [
      ['unknown departure', retryOf('missing')],
      ['different cards', retryOf('root', { cards: ['Ah', 'Jc'] })],
      ['different chart', retryOf('root', { chartId: 'starter-cash-btn-open', chartRevision: 1 })],
      ['linked but not a retry deal', drill({ retryOf: 'root', dealMode: 'all' })],
    ];
    for (const [label, input] of cases) expect(() => store.recordDrillResult(input, label), label).toThrow(InvalidDrillError);
    // Nothing was written by the rejected calls.
    expect(store.listAttempts().map((a) => a.id)).toEqual(['root']);
    expect(store.drillCounts()).toEqual([]);
  });

  it('an unlinked retry deal (retrying a hand that was never saved) is just a normal decision', () => {
    expect(store.recordDrillResult(drill({ dealMode: 'retry' }), 'x')).toMatchObject({ stored: 'count', reviewedAttemptIds: [] });
  });

  it('reports a missing chart revision as not found, before anything is stored', () => {
    expect(() => store.recordDrillResult(drill({ chartRevision: 99 }), 'x')).toThrow(NotFoundError);
    expect(store.drillProgress()).toEqual([]);
  });
});

describe('archive', () => {
  it('returns null for an unknown attempt and keeps the first timestamp when archived twice', () => {
    expect(store.setAttemptArchived('missing', true)).toBeNull();
    store.recordDrillResult(drill({ action: fold }), 'a');
    const first = store.setAttemptArchived('a', true)!.archivedAt;
    expect(store.setAttemptArchived('a', true)!.archivedAt).toBe(first);
    expect(store.setAttemptArchived('a', false)!.archivedAt).toBeNull();
    expect(store.setAttemptArchived('a', false)!.archivedAt).toBeNull();
  });
});

describe('drill progress', () => {
  it('sums every hand and action counted for a revision, and keeps revisions apart', () => {
    store.recordDrillResult(drill(), '1'); // AJo call
    store.recordDrillResult(drill({ action: { kind: 'raise', to: 800 } }), '2'); // AJo 3-bet
    store.recordDrillResult(drill({ cards: ['As', 'Ad'], action: { kind: 'raise', to: 800 } }), '3'); // AA 3-bet
    store.recordDrillResult(drill({ cards: ['7c', '2d'], action: fold }), '4'); // 72o fold
    store.recordDrillResult(drill({ cards: ['7c', '2d'], action: fold }), '5');
    store.recordDrillResult(drill({ cards: ['As', 'Ad'], action: fold }), 'dep'); // AA fold: departure

    const current = store.getChart('starter-cash-btn-vs-co')!;
    const renamed = store.saveChart({ ...current.chart, name: 'Renamed' }, 'rename', current.revision);
    store.recordDrillResult(drill({ chartRevision: renamed.revision }), '6');

    expect(store.drillProgress()).toEqual([
      expect.objectContaining({ chartRevision: 1, chartName: 'BTN vs CO open', supported: 5, actionDepartures: 1, sizingDepartures: 0 }),
      expect.objectContaining({ chartRevision: renamed.revision, chartName: 'Renamed', supported: 1, actionDepartures: 0, sizingDepartures: 0 }),
    ]);
  });

  it('lists a chart with only departures, and archiving does not change progress', () => {
    store.recordDrillResult(drill({ action: { kind: 'raise', to: 1000 } }), 'sizing');
    const before = store.drillProgress();
    expect(before).toMatchObject([{ supported: 0, actionDepartures: 0, sizingDepartures: 1 }]);
    store.setAttemptArchived('sizing', true);
    expect(store.drillProgress()).toEqual(before);
  });
});

describe('review API edge cases', () => {
  it('rejects malformed archive and retry requests', async () => {
    const app = createApp(store).listen(0, '127.0.0.1');
    try {
      await once(app, 'listening');
      const api = `http://127.0.0.1:${(app.address() as AddressInfo).port}/api`;
      const send = (method: string, path: string, body?: string) => fetch(api + path, { method, body });
      store.recordDrillResult(drill({ action: fold }), 'root');

      expect((await send('PATCH', '/drills/attempts/root', '{not json')).status).toBe(400);
      expect((await send('PATCH', '/drills/attempts/root', JSON.stringify({}))).status).toBe(400);
      expect((await send('PATCH', '/drills/attempts/root', JSON.stringify({ archived: 1 }))).status).toBe(400);
      expect((await send('PATCH', '/drills/attempts', JSON.stringify({ archived: true }))).status).toBe(404);
      expect((await send('GET', '/drills/progress/extra')).status).toBe(404);
      const badRetry = await send('POST', '/drills', JSON.stringify(retryOf('root', { cards: ['Kd', 'Kc'] })));
      expect(badRetry.status).toBe(400);
      expect((await badRetry.json()).error).toContain('saved departure');
      expect(store.getAttempt('root')?.archivedAt).toBeNull();
    } finally {
      await new Promise<void>((done) => app.close(() => done()));
    }
  });
});

describe('drill evidence for trends', () => {
  it('judges counted actions on the revision drilled, departures on their saved snapshot, and keeps archived departures', () => {
    const id = 'starter-cash-btn-vs-co';
    const r1 = store.getChart(id)!;
    const ajo = referenceMix(r1.chart, 'AJo');
    store.recordDrillResult(drill({ chartRevision: r1.revision }), 'c1');
    store.recordDrillResult(drill({ chartRevision: r1.revision }), 'c2');
    const departure = store.recordDrillResult(drill({ chartRevision: r1.revision, action: fold }), 'd1');
    store.setAttemptArchived('d1', true);

    // Change AJo to always fold: earlier evidence must keep the old reference.
    const edited = structuredClone(r1.chart);
    edited.frequencies.AJo = { fold: 100 };
    const r2 = store.saveChart(edited, 'Fold AJo', r1.revision);
    store.recordDrillResult(drill({ chartRevision: r2.revision, action: fold }), 'c3');

    const evidence = store.drillEvidence();
    const counted = evidence.filter((e) => e.chartRevision === r1.revision && e.action === actionKind(departure.grade.chosen.kind) && e.count === 1);
    expect(counted).toHaveLength(1); // the departure, kept although archived
    expect(counted[0].reference).toEqual(mixFromKeys(departure.grade.options));
    expect(evidence.find((e) => e.chartRevision === r1.revision && e.action === 'call')).toMatchObject({ count: 2, reference: ajo, handClass: 'AJo', sample: 'drill' });
    expect(evidence.find((e) => e.chartRevision === r2.revision)).toMatchObject({ action: 'fold', count: 1, reference: { fold: 100, call: 0, raise: 0 } });
    expect(spotTrends(evidence).map((t) => t.decisions)).toEqual([4]);
  });

  it('is served by the API', async () => {
    store.recordDrillResult(drill(), 'c1');
    const app = createApp(store).listen(0, '127.0.0.1');
    try {
      await once(app, 'listening');
      const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/api/trends/drills`);
      expect(await res.json()).toMatchObject([{ sample: 'drill', handClass: 'AJo', action: 'call', count: 1 }]);
    } finally {
      await new Promise<void>((done) => app.close(() => done()));
    }
  });
});
