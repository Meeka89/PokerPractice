/**
 * Local SQLite store. Schema changes are applied as numbered migrations so
 * that saved hands, presets, and (later) chart revisions and attempts survive
 * upgrades. Hands are stored as JSON documents with a format version, plus
 * an append-only revision history.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { migrateHand, migrateSettings } from '../src/engine/hand.ts';
import { stakesLabel } from '../src/engine/money.ts';
import { replayHand } from '../src/engine/replay.ts';
import type { GameSettings, HandRecord, Preset } from '../src/engine/types.ts';
import { cardLabel } from '../src/engine/cards.ts';
import { gradeAction, makeOption, optionKey, type Chart, type ChartRevision } from '../src/engine/charts.ts';
import { preflopDecisions, type PreflopDecision } from '../src/engine/decisions.ts';
import { buildDrillHand, drillActionProblem } from '../src/engine/drill.ts';
import { starterCharts } from '../src/engine/starterCharts.ts';
import type { DrillAttempt, DrillCount, DrillProgress, DrillResult, DrillResultInput } from '../src/engine/attempts.ts';

export class ConflictError extends Error {}
export class NotFoundError extends Error {}
export class InvalidDrillError extends Error {}

type Migration = string | ((db: DatabaseSync) => void);

const MIGRATIONS: Migration[] = [
  // 1: hands, hand revisions, presets
  `CREATE TABLE hands (
     id TEXT PRIMARY KEY,
     origin_kind TEXT NOT NULL,
     source_hand_id TEXT,
     game_type TEXT NOT NULL,
     played_at TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     deleted_at TEXT,
     revision INTEGER NOT NULL,
     data TEXT NOT NULL
   );
   CREATE TABLE hand_revisions (
     hand_id TEXT NOT NULL REFERENCES hands(id),
     revision INTEGER NOT NULL,
     saved_at TEXT NOT NULL,
     data TEXT NOT NULL,
     PRIMARY KEY (hand_id, revision)
   );
   CREATE TABLE presets (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL,
     settings TEXT NOT NULL
   );`,
  // 2: reference charts with revisions, drill attempts, and drill counts
  `CREATE TABLE charts (
     id TEXT PRIMARY KEY,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     deleted_at TEXT,
     revision INTEGER NOT NULL,
     data TEXT NOT NULL
   );
   CREATE TABLE chart_revisions (
     chart_id TEXT NOT NULL REFERENCES charts(id),
     revision INTEGER NOT NULL,
     saved_at TEXT NOT NULL,
     note TEXT NOT NULL,
     data TEXT NOT NULL,
     PRIMARY KEY (chart_id, revision)
   );
   CREATE TABLE drill_attempts (
     id TEXT PRIMARY KEY,
     chart_id TEXT NOT NULL,
     chart_revision INTEGER NOT NULL,
     created_at TEXT NOT NULL,
     retry_of TEXT,
     data TEXT NOT NULL,
     FOREIGN KEY (chart_id, chart_revision) REFERENCES chart_revisions(chart_id, revision)
   );
   CREATE TABLE drill_counts (
     chart_id TEXT NOT NULL,
     chart_revision INTEGER NOT NULL,
     hand_class TEXT NOT NULL,
     action_key TEXT NOT NULL,
     count INTEGER NOT NULL,
     last_at TEXT NOT NULL,
     PRIMARY KEY (chart_id, chart_revision, hand_class, action_key),
     FOREIGN KEY (chart_id, chart_revision) REFERENCES chart_revisions(chart_id, revision)
   );`,
  // 3: seed the illustrative starter charts once (deleting one later does not bring it back)
  (db) => {
    const now = new Date().toISOString();
    for (const chart of starterCharts(now)) {
      const data = JSON.stringify(chart);
      db.prepare('INSERT INTO charts (id, created_at, updated_at, revision, data) VALUES (?,?,?,1,?)').run(chart.id, now, now, data);
      db.prepare('INSERT INTO chart_revisions (chart_id, revision, saved_at, note, data) VALUES (?,1,?,?,?)').run(chart.id, now, 'Illustrative starter range', data);
    }
  },
  // 4: the big blind's ante reduces its available raise-to from 25 BB to 24 BB.
  (db) => {
    const id = 'starter-mtt-bb-vs-btn';
    const row = db.prepare('SELECT data, revision FROM charts WHERE id = ? AND deleted_at IS NULL').get(id) as
      { data: string; revision: number } | undefined;
    if (!row) return;
    const chart = JSON.parse(row.data) as Chart;
    if (chart.spot.gameType !== 'tournament' || chart.spot.heroPosition !== 'BB' ||
        chart.spot.depth !== 2500 || !chart.options.some((o) => o.key === 'raise:2500')) return;
    const shove = makeOption('raise', 2400);
    chart.options = chart.options.filter((o) => o.key !== 'raise:2500');
    if (!chart.options.some((o) => o.key === shove.key)) chart.options.push(shove);
    for (const frequencies of Object.values(chart.frequencies)) {
      const moved = frequencies['raise:2500'];
      if (moved !== undefined) frequencies[shove.key] = (frequencies[shove.key] ?? 0) + moved;
      delete frequencies['raise:2500'];
    }
    chart.updatedAt = new Date().toISOString();
    const data = JSON.stringify(chart);
    const revision = row.revision + 1;
    db.prepare('UPDATE charts SET updated_at=?, revision=?, data=? WHERE id=?').run(chart.updatedAt, revision, data, id);
    db.prepare('INSERT INTO chart_revisions (chart_id, revision, saved_at, note, data) VALUES (?,?,?,?,?)')
      .run(id, revision, chart.updatedAt, 'Adjusted the all-in size for the big-blind ante', data);
  },
  // 5: archive reviewed departures separately from their original grades.
  'ALTER TABLE drill_attempts ADD COLUMN archived_at TEXT',
  // 6: retry chains are walked by retry_of when a hand is answered correctly.
  'CREATE INDEX IF NOT EXISTS drill_attempts_retry_of ON drill_attempts (retry_of)',
];

interface StoredAttempt {
  data: string;
  archived_at: string | null;
}

function readAttempt(row: StoredAttempt): DrillAttempt {
  return { ...JSON.parse(row.data), archivedAt: row.archived_at };
}

export interface HandSummary {
  id: string;
  label: string;
  originKind: string;
  gameType: string;
  stakes: string;
  playedAt: string | null;
  updatedAt: string;
  revision: number;
  heroPosition: string;
  heroCards: string;
  status: string;
  issueCount: number;
  actionCount: number;
  hasDecisionPoint: boolean;
}

export class Store {
  readonly db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate() {
    this.db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
    const row = this.db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number | null };
    const current = row.v ?? 0;
    MIGRATIONS.forEach((sql, i) => {
      const version = i + 1;
      if (version <= current) return;
      this.db.exec('BEGIN');
      try {
        if (typeof sql === 'string') this.db.exec(sql);
        else sql(this.db);
        this.db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(version, new Date().toISOString());
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        throw e;
      }
    });
  }

  schemaVersion(): number {
    return (this.db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number }).v;
  }

  close() {
    this.db.close();
  }

  listHands(): HandSummary[] {
    const rows = this.db
      .prepare('SELECT data, revision FROM hands WHERE deleted_at IS NULL ORDER BY COALESCE(played_at, created_at) DESC, updated_at DESC')
      .all() as { data: string; revision: number }[];
    return rows.map((r) => summarize(migrateHand(JSON.parse(r.data)), r.revision));
  }

  getHand(id: string): { hand: HandRecord; revision: number } | null {
    const row = this.db.prepare('SELECT data, revision FROM hands WHERE id = ? AND deleted_at IS NULL').get(id) as
      | { data: string; revision: number }
      | undefined;
    return row ? { hand: migrateHand(JSON.parse(row.data)), revision: row.revision } : null;
  }

  /** Inserts or updates a hand and appends a revision. */
  saveHand(input: HandRecord): { hand: HandRecord; revision: number } {
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT revision, created_at FROM hands WHERE id = ?').get(input.id) as
      | { revision: number; created_at: string }
      | undefined;
    const hand: HandRecord = { ...input, createdAt: existing?.created_at ?? input.createdAt ?? now, updatedAt: now };
    const revision = (existing?.revision ?? 0) + 1;
    const data = JSON.stringify(hand);
    const sourceId = hand.origin.kind === 'practice' ? hand.origin.sourceHandId : null;
    this.db.exec('BEGIN');
    try {
      if (existing) {
        this.db
          .prepare('UPDATE hands SET origin_kind=?, source_hand_id=?, game_type=?, played_at=?, updated_at=?, deleted_at=NULL, revision=?, data=? WHERE id=?')
          .run(hand.origin.kind, sourceId, hand.settings.game.type, hand.playedAt, now, revision, data, hand.id);
      } else {
        this.db
          .prepare('INSERT INTO hands (id, origin_kind, source_hand_id, game_type, played_at, created_at, updated_at, revision, data) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(hand.id, hand.origin.kind, sourceId, hand.settings.game.type, hand.playedAt, hand.createdAt, now, revision, data);
      }
      this.db.prepare('INSERT INTO hand_revisions (hand_id, revision, saved_at, data) VALUES (?,?,?,?)').run(hand.id, revision, now, data);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { hand, revision };
  }

  /** Soft delete: the row and its revisions stay in the file. */
  deleteHand(id: string): boolean {
    const res = this.db.prepare('UPDATE hands SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(new Date().toISOString(), id);
    return Number(res.changes) > 0;
  }

  handRevisions(id: string): { revision: number; savedAt: string }[] {
    return (this.db.prepare('SELECT revision, saved_at FROM hand_revisions WHERE hand_id = ? ORDER BY revision').all(id) as {
      revision: number;
      saved_at: string;
    }[]).map((r) => ({ revision: r.revision, savedAt: r.saved_at }));
  }

  listPresets(): Preset[] {
    const rows = this.db.prepare('SELECT id, name, settings FROM presets ORDER BY created_at').all() as { id: string; name: string; settings: string }[];
    return rows.map((r) => ({ id: r.id, name: r.name, builtIn: false, settings: migrateSettings(JSON.parse(r.settings)) as GameSettings }));
  }

  savePreset(preset: Preset): Preset {
    this.db
      .prepare('INSERT INTO presets (id, name, created_at, settings) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, settings=excluded.settings')
      .run(preset.id, preset.name, new Date().toISOString(), JSON.stringify(preset.settings));
    return { ...preset, builtIn: false };
  }

  deletePreset(id: string): boolean {
    return Number(this.db.prepare('DELETE FROM presets WHERE id = ?').run(id).changes) > 0;
  }

  /* ---------------- Charts ---------------- */

  private toRevision(row: { data: string; revision: number; saved_at: string; note: string }): ChartRevision {
    return { chart: JSON.parse(row.data) as Chart, revision: row.revision, savedAt: row.saved_at, note: row.note };
  }

  /** Current revision of every chart that hasn't been deleted. */
  listCharts(): ChartRevision[] {
    const rows = this.db.prepare(`SELECT r.data, r.revision, r.saved_at, r.note FROM charts c
      JOIN chart_revisions r ON r.chart_id = c.id AND r.revision = c.revision
      WHERE c.deleted_at IS NULL ORDER BY c.id`).all() as { data: string; revision: number; saved_at: string; note: string }[];
    return rows.map((r) => this.toRevision(r));
  }

  getChart(id: string, revision?: number): ChartRevision | null {
    const row = (revision === undefined
      ? this.db.prepare(`SELECT r.data, r.revision, r.saved_at, r.note FROM charts c JOIN chart_revisions r ON r.chart_id = c.id AND r.revision = c.revision
          WHERE c.id = ? AND c.deleted_at IS NULL`).get(id)
      : this.db.prepare('SELECT data, revision, saved_at, note FROM chart_revisions WHERE chart_id = ? AND revision = ?').get(id, revision)) as
      { data: string; revision: number; saved_at: string; note: string } | undefined;
    return row ? this.toRevision(row) : null;
  }

  chartRevisions(id: string): { revision: number; savedAt: string; note: string }[] {
    return (this.db.prepare('SELECT revision, saved_at, note FROM chart_revisions WHERE chart_id = ? ORDER BY revision DESC').all(id) as
      { revision: number; saved_at: string; note: string }[]).map((r) => ({ revision: r.revision, savedAt: r.saved_at, note: r.note }));
  }

  /**
   * Saves a new revision. `baseRevision` is the revision the editor started
   * from (null for a new chart); a mismatch means someone saved in between.
   */
  saveChart(input: Chart, note: string, baseRevision: number | null): ChartRevision {
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT revision, created_at, deleted_at FROM charts WHERE id = ?').get(input.id) as
      { revision: number; created_at: string; deleted_at: string | null } | undefined;
    if ((existing?.revision ?? null) !== baseRevision) {
      throw new ConflictError(existing ? `This chart is now at revision ${existing.revision}; reload it before saving` : 'This chart no longer exists');
    }
    const chart: Chart = { ...input, createdAt: existing?.created_at ?? now, updatedAt: now };
    const revision = (existing?.revision ?? 0) + 1;
    const data = JSON.stringify(chart);
    this.transaction(() => {
      if (existing) this.db.prepare('UPDATE charts SET updated_at=?, deleted_at=NULL, revision=?, data=? WHERE id=?').run(now, revision, data, chart.id);
      else this.db.prepare('INSERT INTO charts (id, created_at, updated_at, revision, data) VALUES (?,?,?,?,?)').run(chart.id, now, now, revision, data);
      this.db.prepare('INSERT INTO chart_revisions (chart_id, revision, saved_at, note, data) VALUES (?,?,?,?,?)').run(chart.id, revision, now, note, data);
    });
    return { chart, revision, savedAt: now, note };
  }

  /** Soft delete: revisions stay so earlier attempts keep their reference. */
  deleteChart(id: string): boolean {
    return Number(this.db.prepare('UPDATE charts SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(new Date().toISOString(), id).changes) > 0;
  }

  /* ---------------- Drills ---------------- */

  /** Grades against the revision the player saw and stores an attempt (departure) or a count (supported). */
  recordDrillResult(input: DrillResultInput, id: string): DrillResult {
    const rev = this.getChart(input.chartId, input.chartRevision);
    if (!rev) throw new NotFoundError(`Chart ${input.chartId} revision ${input.chartRevision} not found`);
    const source = input.retryOf === null ? null : this.getAttempt(input.retryOf);
    if (input.retryOf !== null && (input.dealMode !== 'retry' || !source || source.chartId !== input.chartId ||
        !source.cards.every((card) => input.cards.includes(card)))) {
      throw new InvalidDrillError('A linked retry must use the saved departure’s chart and cards');
    }
    let table;
    try {
      table = buildDrillHand(rev.chart.spot, input.cards);
    } catch (error) {
      throw new InvalidDrillError(error instanceof Error ? error.message : String(error));
    }
    const problem = drillActionProblem(table, input.action);
    if (problem) throw new InvalidDrillError(problem);
    const { handClass } = table;
    const grade = gradeAction(rev.chart, handClass, input.action);
    const now = new Date().toISOString();
    if (grade.supported) {
      const key = optionKey(input.action.kind, input.action.to);
      let reviewedAttemptIds: string[] = [];
      this.transaction(() => {
        this.db.prepare(`INSERT INTO drill_counts (chart_id, chart_revision, hand_class, action_key, count, last_at) VALUES (?,?,?,?,1,?)
          ON CONFLICT DO UPDATE SET count = count + 1, last_at = excluded.last_at`).run(input.chartId, input.chartRevision, handClass, key, now);
        if (source) reviewedAttemptIds = this.archiveRetryChain(source.id, now);
      });
      return { grade, stored: 'count', attemptId: null, reviewedAttemptIds };
    }
    const attempt: Omit<DrillAttempt, 'archivedAt'> = {
      id, createdAt: now, chartId: input.chartId, chartRevision: input.chartRevision, chartName: rev.chart.name, spot: rev.chart.spot,
      provenance: rev.chart.provenance, cards: input.cards, handClass, action: input.action, grade, seed: input.seed, dealMode: input.dealMode, retryOf: input.retryOf,
    };
    this.db.prepare('INSERT INTO drill_attempts (id, chart_id, chart_revision, created_at, retry_of, data) VALUES (?,?,?,?,?,?)')
      .run(id, input.chartId, input.chartRevision, now, input.retryOf, JSON.stringify(attempt));
    return { grade, stored: 'attempt', attemptId: id, reviewedAttemptIds: [] };
  }

  /**
   * A supported answer resolves the hand, so archive every pending departure
   * for it: the original and any missed retries linked to it, in either
   * direction. Returns the ids that were archived by this call.
   */
  private archiveRetryChain(attemptId: string, now: string): string[] {
    const rows = this.db.prepare(`
      WITH RECURSIVE
        up(id, retry_of, depth) AS (
          SELECT id, retry_of, 0 FROM drill_attempts WHERE id = ?
          UNION ALL
          SELECT a.id, a.retry_of, up.depth + 1 FROM drill_attempts AS a JOIN up ON a.id = up.retry_of WHERE up.depth < 100
        ),
        root(id) AS (SELECT id FROM up ORDER BY depth DESC LIMIT 1),
        chain(id, depth) AS (
          SELECT id, 0 FROM root
          UNION ALL
          SELECT a.id, chain.depth + 1 FROM drill_attempts AS a JOIN chain ON a.retry_of = chain.id WHERE chain.depth < 100
        )
      UPDATE drill_attempts SET archived_at = ?
      WHERE archived_at IS NULL AND id IN (SELECT id FROM chain)
      RETURNING id
    `).all(attemptId, now) as { id: string }[];
    return rows.map((r) => r.id).sort();
  }

  listAttempts(): DrillAttempt[] {
    return (this.db.prepare('SELECT data, archived_at FROM drill_attempts ORDER BY created_at DESC').all() as unknown as StoredAttempt[])
      .map(readAttempt);
  }

  getAttempt(id: string): DrillAttempt | null {
    const row = this.db.prepare('SELECT data, archived_at FROM drill_attempts WHERE id = ?').get(id) as StoredAttempt | undefined;
    return row ? readAttempt(row) : null;
  }

  setAttemptArchived(id: string, archived: boolean): DrillAttempt | null {
    const row = this.db.prepare(`
      UPDATE drill_attempts
      SET archived_at = CASE WHEN ? THEN COALESCE(archived_at, ?) ELSE NULL END
      WHERE id = ?
      RETURNING data, archived_at
    `).get(archived ? 1 : 0, new Date().toISOString(), id) as StoredAttempt | undefined;
    return row ? readAttempt(row) : null;
  }

  drillCounts(): DrillCount[] {
    return (this.db.prepare('SELECT * FROM drill_counts ORDER BY last_at DESC').all() as {
      chart_id: string; chart_revision: number; hand_class: string; action_key: string; count: number; last_at: string;
    }[]).map((r) => ({ chartId: r.chart_id, chartRevision: r.chart_revision, handClass: r.hand_class, actionKey: r.action_key, count: r.count, lastAt: r.last_at }));
  }

  /** Combines counted actions and saved departures against each original chart revision. */
  drillProgress(): DrillProgress[] {
    const rows = this.db.prepare(`
      WITH results AS (
        SELECT chart_id, chart_revision, SUM(count) AS supported, 0 AS action_departures, 0 AS sizing_departures
        FROM drill_counts
        GROUP BY chart_id, chart_revision
        UNION ALL
        SELECT chart_id, chart_revision, 0,
          COUNT(*) FILTER (WHERE json_extract(data, '$.grade.departure') = 'action'),
          COUNT(*) FILTER (WHERE json_extract(data, '$.grade.departure') = 'sizing')
        FROM drill_attempts
        GROUP BY chart_id, chart_revision
      ), totals AS (
        SELECT chart_id, chart_revision, SUM(supported) AS supported,
          SUM(action_departures) AS action_departures, SUM(sizing_departures) AS sizing_departures
        FROM results
        GROUP BY chart_id, chart_revision
      )
      SELECT totals.*, json_extract(revision.data, '$.name') AS chart_name, json_extract(revision.data, '$.spot') AS spot
      FROM totals
      JOIN chart_revisions AS revision ON revision.chart_id = totals.chart_id AND revision.revision = totals.chart_revision
      ORDER BY chart_name COLLATE NOCASE, totals.chart_id, totals.chart_revision DESC
    `).all() as {
      chart_id: string; chart_revision: number; chart_name: string; spot: string;
      supported: number; action_departures: number; sizing_departures: number;
    }[];
    return rows.map((row) => ({
      chartId: row.chart_id,
      chartRevision: row.chart_revision,
      chartName: row.chart_name,
      spot: JSON.parse(row.spot) as DrillProgress['spot'],
      supported: row.supported,
      actionDepartures: row.action_departures,
      sizingDepartures: row.sizing_departures,
    }));
  }

  /** The hero's preflop decisions from every hand in the library. */
  listDecisions(): PreflopDecision[] {
    const rows = this.db.prepare('SELECT data FROM hands WHERE deleted_at IS NULL').all() as { data: string }[];
    return rows.flatMap((r) => preflopDecisions(migrateHand(JSON.parse(r.data))));
  }

  private transaction(fn: () => void) {
    this.db.exec('BEGIN');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}

export function summarize(hand: HandRecord, revision: number): HandSummary {
  const rep = replayHand(hand);
  const cards = hand.holeCards[String(hand.heroSeat)];
  return {
    id: hand.id,
    label: hand.label,
    originKind: hand.origin.kind,
    gameType: hand.settings.game.type,
    stakes: stakesLabel(hand.settings),
    playedAt: hand.playedAt,
    updatedAt: hand.updatedAt,
    revision,
    heroPosition: rep.positions[hand.heroSeat] ?? '?',
    heroCards: cards ? cards.map(cardLabel).join(' ') : '?? ??',
    status: rep.status,
    issueCount: rep.issues.filter((i) => i.level === 'error').length + rep.setupErrors.length,
    actionCount: hand.actions.length,
    hasDecisionPoint: hand.decisionPoint !== null,
  };
}
