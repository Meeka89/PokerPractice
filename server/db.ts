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

const MIGRATIONS: string[] = [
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
];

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
        this.db.exec(sql);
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
