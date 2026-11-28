import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, newHand } from '../src/engine/hand.ts';
import type { DrillResultInput } from '../src/engine/attempts.ts';
import { makeOption, validateChart } from '../src/engine/charts.ts';
import { ConflictError, Store } from './db.ts';
import { createApp } from './main.ts';

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), 'poker-m2-'));
  dirs.push(dir);
  return join(dir, 'test.sqlite');
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const drill = (over: Partial<DrillResultInput> = {}): DrillResultInput => ({
  chartId: 'starter-cash-btn-vs-co', chartRevision: 1, cards: ['Ah', 'Jd'], action: { kind: 'call', to: null }, seed: 1, dealMode: 'all', retryOf: null, ...over,
});

describe('charts and drills in the store', () => {
  it('archives only the linked departure after a chart-supported retry', () => {
    const store = new Store(':memory:');
    try {
      const fold = { kind: 'fold' as const, to: null };
      const source = drill({ action: fold });
      store.recordDrillResult(source, 'departure');
      store.recordDrillResult(source, 'other-departure');
      const retry = drill({ dealMode: 'retry', retryOf: 'departure' });
      expect(store.recordDrillResult({ ...retry, action: fold }, 'missed-retry')).toMatchObject({
        stored: 'attempt', reviewedAttemptIds: [],
      });
      expect(store.getAttempt('departure')?.archivedAt).toBeNull();
      expect(() => store.recordDrillResult({ ...retry, cards: ['As', 'Kd'] }, 'wrong-cards')).toThrow('saved departure');
      expect(store.drillCounts()).toHaveLength(0);
      expect(store.recordDrillResult(retry, 'supported-retry')).toMatchObject({
        stored: 'count', reviewedAttemptIds: ['departure', 'missed-retry'],
      });
      expect(store.getAttempt('departure')?.archivedAt).toEqual(expect.any(String));
      expect(store.getAttempt('missed-retry')?.archivedAt).toEqual(expect.any(String));
      expect(store.getAttempt('other-departure')?.archivedAt).toBeNull();
      expect(store.drillProgress()).toMatchObject([{ supported: 1, actionDepartures: 3, sizingDepartures: 0 }]);
      expect(store.recordDrillResult(retry, 'already-reviewed')).toMatchObject({
        stored: 'count', reviewedAttemptIds: [],
      });
    } finally {
      store.close();
    }
  });

  it('upgrades an existing tournament shove without rewriting earlier grades or revisions', () => {
    const file = tempFile();
    const id = 'starter-mtt-bb-vs-btn';
    const store = new Store(file);
    const current = store.getChart(id)!;
    const chart = current.chart;
    chart.options = chart.options.map((o) => o.key === 'raise:2400' ? makeOption('raise', 2500) : o);
    for (const frequencies of Object.values(chart.frequencies)) {
      if (frequencies['raise:2400'] === undefined) continue;
      frequencies['raise:2500'] = frequencies['raise:2400'];
      delete frequencies['raise:2400'];
    }
    const prior = store.saveChart(chart, 'Existing chart', current.revision);
    store.recordDrillResult(drill({ chartId: id, chartRevision: prior.revision, cards: ['Ah', 'Ad'], action: { kind: 'fold', to: null } }), 'old-attempt');
    store.db.exec('ALTER TABLE drill_attempts DROP COLUMN archived_at; DELETE FROM schema_migrations WHERE version >= 4');
    store.close();

    const upgraded = new Store(file);
    try {
      const fixed = upgraded.getChart(id)!;
      expect(fixed.revision).toBe(prior.revision + 1);
      expect(fixed.chart.frequencies.AA).toEqual({ 'raise:2400': 100 });
      expect(fixed.chart.frequencies['77']['raise:2400']).toBe(50);
      expect(validateChart(fixed.chart)).toEqual([]);
      expect(upgraded.getChart(id, prior.revision)).toEqual(prior);
      expect(upgraded.getAttempt('old-attempt')).toMatchObject({
        archivedAt: null,
        chartRevision: prior.revision,
        grade: { options: expect.arrayContaining([expect.objectContaining({ key: 'raise:2500', frequency: 100 })]) },
      });
    } finally {
      upgraded.close();
    }
  });

  it('upgrades a milestone 1 database: hands kept, starter charts seeded once', () => {
    const file = tempFile();
    // A database exactly as milestone 1 left it (schema version 1) with one hand.
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations VALUES (1, '2026-11-28');
      CREATE TABLE hands (id TEXT PRIMARY KEY, origin_kind TEXT NOT NULL, source_hand_id TEXT, game_type TEXT NOT NULL, played_at TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, revision INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE hand_revisions (hand_id TEXT NOT NULL, revision INTEGER NOT NULL, saved_at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (hand_id, revision));
      CREATE TABLE presets (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL, settings TEXT NOT NULL);`);
    const hand = { ...newHand(BUILT_IN_PRESETS[0].settings, 'old-hand'), heroSeat: 6, holeCards: { 6: ['Ah', 'Jd'] as [string, string] },
      actions: [{ seat: 3, type: 'fold' as const }, { seat: 4, type: 'fold' as const }, { seat: 5, type: 'raise' as const, to: 250 }, { seat: 6, type: 'call' as const }] };
    old.prepare("INSERT INTO hands VALUES ('old-hand','real',NULL,'cash','2026-11-28','x','x',NULL,1,?)").run(JSON.stringify(hand));
    old.close();

    let store = new Store(file);
    expect(store.schemaVersion()).toBe(6);
    expect(store.getHand('old-hand')?.hand.actions).toHaveLength(4);
    const charts = store.listCharts();
    expect(charts.length).toBeGreaterThanOrEqual(15);
    expect(charts.every((c) => c.revision === 1 && c.chart.provenance.kind === 'starter')).toBe(true);
    // Observed decisions come from the library.
    expect(store.listDecisions()).toMatchObject([{ handId: 'old-hand', handClass: 'AJo', spot: { scenario: 'vs-open', villainPosition: 'CO' } }]);
    store.deleteChart('starter-cash-utg-open');
    store.close();

    store = new Store(file);
    expect(store.listCharts().some((c) => c.chart.id === 'starter-cash-utg-open')).toBe(false);
    expect(store.getChart('starter-cash-utg-open', 1)).not.toBeNull(); // revision kept
    store.close();
  });

  it('saves revisions, refuses stale saves, and keeps attempts on the revision they used', () => {
    const file = tempFile();
    let store = new Store(file);
    const r1 = store.getChart('starter-cash-btn-vs-co')!;
    expect(r1.chart.frequencies.AJo).toEqual({ 'raise:800': 50, call: 50 });

    // A departure (folding AJo, which the chart never folds) is stored as a full attempt.
    const fold = store.recordDrillResult(drill({ action: { kind: 'fold', to: null } }), 'a1');
    expect(fold).toMatchObject({ stored: 'attempt', attemptId: 'a1', grade: { departure: 'action' } });
    // Supported actions only increment counts.
    expect(store.recordDrillResult(drill(), 'x').stored).toBe('count');
    expect(store.recordDrillResult(drill(), 'y').stored).toBe('count');
    expect(store.recordDrillResult(drill({ action: { kind: 'raise', to: 800 } }), 'z').stored).toBe('count');
    // Wrong sizing is a departure too.
    expect(store.recordDrillResult(drill({ action: { kind: 'raise', to: 1000 } }), 'a2').grade.departure).toBe('sizing');

    // Edit AJo to always fold and save revision 2.
    const edited = structuredClone(r1.chart);
    edited.name = 'Updated BTN vs CO';
    edited.frequencies.AJo = { fold: 100 };
    const r2 = store.saveChart(edited, 'Fold AJo', 1);
    expect(r2.revision).toBe(2);
    expect(() => store.saveChart(edited, 'stale', 1)).toThrow(ConflictError);

    // The same fold is now supported under revision 2, but the old attempt still says revision 1.
    expect(store.recordDrillResult(drill({ chartRevision: 2, action: { kind: 'fold', to: null } }), 'b').stored).toBe('count');
    const archived = store.setAttemptArchived('a1', true);
    expect(archived?.archivedAt).toEqual(expect.any(String));
    expect(store.setAttemptArchived('a1', true)).toEqual(archived);
    store.close();

    store = new Store(file);
    const a1 = store.getAttempt('a1')!;
    expect(a1.archivedAt).toBe(archived?.archivedAt);
    expect(a1).toMatchObject({ chartRevision: 1, handClass: 'AJo', grade: { departure: 'action' } });
    expect(a1.grade.options.filter((o) => o.frequency > 0).map((o) => o.label)).toEqual(['Call', '3-bet to 8 BB']);
    expect(store.listAttempts().map((a) => a.id).sort()).toEqual(['a1', 'a2']);
    expect(store.listAttempts().find((a) => a.id === 'a1')?.archivedAt).toBe(archived?.archivedAt);
    expect(store.chartRevisions('starter-cash-btn-vs-co').map((r) => r.revision)).toEqual([2, 1]);
    expect(store.getChart('starter-cash-btn-vs-co', 1)?.chart.frequencies.AJo).toEqual({ 'raise:800': 50, call: 50 });
    const counts = store.drillCounts();
    expect(counts.find((c) => c.chartRevision === 1 && c.actionKey === 'call')?.count).toBe(2);
    expect(counts.find((c) => c.chartRevision === 2 && c.actionKey === 'fold')?.count).toBe(1);
    store.deleteChart(r1.chart.id);
    expect(store.drillProgress()).toEqual([
      {
        chartId: r1.chart.id, chartRevision: 1, chartName: r1.chart.name, spot: r1.chart.spot,
        supported: 3, actionDepartures: 1, sizingDepartures: 1,
      },
      {
        chartId: r2.chart.id, chartRevision: 2, chartName: r2.chart.name, spot: r2.chart.spot,
        supported: 1, actionDepartures: 0, sizingDepartures: 0,
      },
    ]);
    expect(store.setAttemptArchived('a1', false)?.archivedAt).toBeNull();
    expect(store.getAttempt('a1')?.grade).toEqual(a1.grade);
    store.close();
  });
});

describe('chart and drill API', () => {
  it('validates charts and drill results', async () => {
    const store = new Store(':memory:');
    const app = createApp(store).listen(0, '127.0.0.1');
    try {
      await once(app, 'listening');
      const api = `http://127.0.0.1:${(app.address() as AddressInfo).port}/api`;
      const call = (method: string, path: string, body?: unknown) => fetch(api + path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
      const current = await (await call('GET', '/charts/starter-cash-btn-vs-co')).json();
      const chart = current.chart;
      expect(await (await call('GET', '/drills/progress')).json()).toEqual([]);

      const bad = structuredClone(chart);
      bad.frequencies.AA = { fold: 40 };
      const rejected = await call('PUT', '/charts/starter-cash-btn-vs-co', { chart: bad, note: 'x', baseRevision: 1 });
      expect(rejected.status).toBe(400);
      expect((await rejected.json()).error).toContain('AA adds up to 40%');

      const impossibleSpot = { ...chart, spot: { ...chart.spot, openTo: 150 } };
      expect((await call('PUT', '/charts/starter-cash-btn-vs-co', { chart: impossibleSpot, note: 'x', baseRevision: 1 })).status).toBe(400);

      const ok = await call('PUT', '/charts/starter-cash-btn-vs-co', { chart, note: 'same', baseRevision: 1 });
      expect((await ok.json()).revision).toBe(2);
      expect((await call('PUT', '/charts/starter-cash-btn-vs-co', { chart, note: 'stale', baseRevision: 1 })).status).toBe(409);
      expect((await (await call('GET', '/charts/starter-cash-btn-vs-co/revisions/1')).json()).revision).toBe(1);

      expect((await call('POST', '/drills', { ...drill(), cards: ['Ah', 'Ah'] })).status).toBe(400);
      expect((await call('POST', '/drills', drill({ chartRevision: 9 }))).status).toBe(404);
      expect((await call('POST', '/drills', drill({ action: { kind: 'raise', to: 300 } }))).status).toBe(400);
      const res = await (await call('POST', '/drills', drill({ action: { kind: 'fold', to: null } }))).json();
      expect(res.stored).toBe('attempt');
      expect((await (await call('GET', `/drills/attempts/${res.attemptId}`)).json()).chartRevision).toBe(1);
      expect(await (await call('GET', '/drills/attempts')).json()).toHaveLength(1);
      expect(await (await call('GET', '/drills/counts')).json()).toEqual([]);
      const progress = await (await call('GET', '/drills/progress')).json();
      expect(progress).toMatchObject([{
        chartId: chart.id, chartRevision: 1, spot: chart.spot,
        supported: 0, actionDepartures: 1, sizingDepartures: 0,
      }]);
      const attemptPath = `/drills/attempts/${res.attemptId}`;
      expect((await call('PATCH', attemptPath, { archived: 'yes' })).status).toBe(400);
      expect((await call('PATCH', '/drills/attempts/missing', { archived: true })).status).toBe(404);
      expect(await (await call('PATCH', attemptPath, { archived: true })).json()).toMatchObject({
        id: res.attemptId, archivedAt: expect.any(String),
      });
      expect(await (await call('GET', '/drills/progress')).json()).toEqual(progress);
      expect(await (await call('PATCH', attemptPath, { archived: false })).json()).toMatchObject({
        id: res.attemptId, archivedAt: null,
      });
      expect(await (await call('POST', '/drills', drill({ retryOf: res.attemptId, dealMode: 'retry' }))).json())
        .toMatchObject({ stored: 'count', reviewedAttemptIds: [res.attemptId] });
      expect(await (await call('GET', attemptPath)).json()).toMatchObject({ archivedAt: expect.any(String) });
    } finally {
      await new Promise<void>((done) => app.close(() => done()));
      store.close();
    }
  });
});
