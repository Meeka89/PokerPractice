import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, newHand } from '../src/engine/hand.ts';
import { Store } from './db.ts';

const dirs: string[] = [];
function tempFile() {
  const dir = mkdtempSync(join(tmpdir(), 'poker-'));
  dirs.push(dir);
  return join(dir, 'test.sqlite');
}
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('Store', () => {
  it('restores a live backup with hand revisions and saved presets', () => {
    const file = tempFile();
    const target = file + '.backup';
    const store = new Store(file);
    try {
      const settings = BUILT_IN_PRESETS[1].settings;
      const hand = newHand(settings, 'hyper');
      store.saveHand(hand);
      store.saveHand({ ...hand, label: 'second save' });
      store.savePreset({ id: 'hyper-preset', name: 'Hyper', settings, builtIn: false });
      execFileSync(process.execPath, [fileURLToPath(new URL('./backup.ts', import.meta.url)), target],
        { env: { ...process.env, POKER_DATA_FILE: file } });
      store.deleteHand(hand.id);
      const restored = new Store(target);
      try {
        expect(restored.getHand(hand.id)).toMatchObject({ revision: 2, hand: { label: 'second save' } });
        expect(restored.handRevisions(hand.id)).toHaveLength(2);
        expect(restored.listPresets()[0].settings).toEqual(settings);
      } finally {
        restored.close();
      }
    } finally {
      store.close();
    }
  });

  it('persists hands, revisions, and presets across reopen', () => {
    const file = tempFile();
    const settings = BUILT_IN_PRESETS[0].settings;
    let store = new Store(file);
    const hand = newHand(settings, 'hand-1');
    hand.actions = [{ seat: 3, type: 'fold' }];
    store.saveHand(hand);
    store.saveHand({ ...hand, actions: [...hand.actions, { seat: 4, type: 'raise', to: 300 }] });
    store.savePreset({ id: 'p1', name: 'My preset', builtIn: false, settings });
    store.close();

    store = new Store(file);
    expect(store.schemaVersion()).toBe(1);
    const loaded = store.getHand('hand-1');
    expect(loaded?.revision).toBe(2);
    expect(loaded?.hand.actions).toEqual([{ seat: 3, type: 'fold' }, { seat: 4, type: 'raise', to: 300 }]);
    expect(store.handRevisions('hand-1').map((r) => r.revision)).toEqual([1, 2]);
    expect(store.listHands()[0]).toMatchObject({ id: 'hand-1', heroPosition: 'SB', status: 'partial', actionCount: 2 });
    expect(store.listPresets()[0].name).toBe('My preset');

    expect(store.deleteHand('hand-1')).toBe(true);
    expect(store.getHand('hand-1')).toBeNull();
    expect(store.handRevisions('hand-1').length).toBe(2); // history kept
    store.close();
  });
});
