/**
 * Writes a consistent snapshot of the data file to backups/ using SQLite's
 * VACUUM INTO. Safe to run while the server is running.
 *   npm run backup            -> backups/pokerpractice-<timestamp>.sqlite
 *   npm run backup -- <file>  -> that file
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataFile = resolve(process.env.POKER_DATA_FILE ?? join(root, 'data', 'pokerpractice.sqlite'));
if (!existsSync(dataFile)) {
  console.error(`No data file at ${dataFile}`);
  process.exit(1);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = resolve(process.argv[2] ?? join(root, 'backups', `pokerpractice-${stamp}.sqlite`));
if (existsSync(target)) {
  console.error(`Refusing to overwrite ${target}`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });
const db = new DatabaseSync(dataFile, { readOnly: true });
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(`Backup written to ${target}`);
