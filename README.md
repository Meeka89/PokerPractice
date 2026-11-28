# Poker Practice

A local No-Limit Hold'em practice trainer for one player on one PC. See [roadmap.md](roadmap.md) for goals and milestone status.

## Requirements

- Node.js 24 or newer. The server uses Node's built-in `node:sqlite` and runs TypeScript directly, so there are no native add-ons to compile.

## Launch

First time only:

```powershell
npm install
```

Start the app:

```powershell
npm start
```

Or double-click `start.cmd`. Then open <http://localhost:5317> in a desktop browser. This also works over remote desktop, because the server runs on the PC.

`npm start` builds the client and starts the server. After the first build, `npm run serve` starts the server without rebuilding. Stop it with Ctrl+C.

For development, `npm run dev` runs the server with auto-restart plus the Vite dev server at <http://localhost:5318>.

The server listens on 127.0.0.1 only. To use a different port, set `POKER_PORT`.

## Where data lives

Every hand is recorded in big blinds, with its cash stakes or tournament buy-in kept as a label. All hands, presets, reference charts (with every revision), drill departures, and drill counts are in one SQLite file:

```
data/pokerpractice.sqlite
```

Set `POKER_DATA_FILE` to keep the file somewhere else. Every save adds a row to the hand's or chart's revision history. Deleting a hand or chart only hides it, so its revisions stay in the file. That way, saved drill attempts can still show the chart revision they were graded against. The illustrative starter charts are added once, when a database is first upgraded to schema 3. A deleted starter chart is not added back. Schema changes run as numbered migrations on startup, so a newer version upgrades the existing file in place.

## Backup

```powershell
npm run backup
```

This writes a consistent snapshot to `backups/pokerpractice-<timestamp>.sqlite` using SQLite's `VACUUM INTO`. It is safe while the app is running. To write somewhere else, such as a USB drive or cloud folder:

```powershell
npm run backup -- D:\PokerBackups\poker.sqlite
```

Make a backup before upgrading the app.

## Restore

1. Stop the server (Ctrl+C).
2. Move the current `data\pokerpractice.sqlite` aside. If `pokerpractice.sqlite-wal` and `pokerpractice.sqlite-shm` exist, move them aside too.
3. Copy the backup file to `data\pokerpractice.sqlite`.
4. Start the app again.

## Tests

```powershell
npm test
```

```powershell
npm run typecheck
```

The suite includes betting-rule regressions, API round trips, and restoring a live SQLite backup with its hand revisions and presets. Tests use temporary databases. Run `npm run build` to verify the production client bundle.

## Layout

- `src/engine/`: the single rules engine (turn order, legal actions, streets, pots, side pots, stacks) and exact money parsing. It is shared by the client and server.
- `server/`: the SQLite store, migrations, JSON API, and backup script.
- `src/client/`: the React UI (hand library, guided hand entry, replay, chart library and editor, observed play, and drills).
- `src/engine/range.ts`, `charts.ts`, `starterCharts.ts`, `decisions.ts`, `drill.ts`: hand classes and range notation, chart keys and grading, the starter ranges, classifying logged preflop decisions, and building drill spots.
