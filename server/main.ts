/**
 * Local server: JSON API over the SQLite store, plus the built client from
 * dist/. Listens on localhost only.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILT_IN_PRESETS } from '../src/engine/hand.ts';
import type { Preset } from '../src/engine/types.ts';
import { chartProblems, isDrillInput, isHand, isSettings } from './records.ts';
import { ConflictError, InvalidDrillError, NotFoundError, Store } from './db.ts';
import { randomUUID } from 'node:crypto';
import type { Chart } from '../src/engine/charts.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const dataFile = resolve(process.env.POKER_DATA_FILE ?? join(root, 'data', 'pokerpractice.sqlite'));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null; // Routes return a 400 for invalid documents.
  }
}

export function createApp(store: Store, distDir = join(root, 'dist')) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      if (parts[0] === 'api') {
        const [, resource, id, sub, subId] = parts;
        const method = req.method ?? 'GET';
        if (resource === 'health') return send(res, 200, { ok: true, schemaVersion: store.schemaVersion(), dataFile });
        if (resource === 'hands' && !id && method === 'GET') return send(res, 200, store.listHands());
        if (resource === 'hands' && id && sub === 'revisions' && method === 'GET') return send(res, 200, store.handRevisions(id));
        if (resource === 'hands' && id && method === 'GET') {
          const found = store.getHand(id);
          return found ? send(res, 200, found) : send(res, 404, { error: 'Hand not found' });
        }
        if (resource === 'hands' && id && method === 'PUT') {
          const body = await readJson(req);
          if (!isHand(body) || body.id !== id) return send(res, 400, { error: 'Body is not a supported hand record for this id' });
          return send(res, 200, store.saveHand(body));
        }
        if (resource === 'hands' && id && method === 'DELETE') {
          return store.deleteHand(id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Hand not found' });
        }
        if (resource === 'presets' && !id && method === 'GET') return send(res, 200, [...BUILT_IN_PRESETS, ...store.listPresets()]);
        if (resource === 'presets' && id && method === 'PUT') {
          const body = (await readJson(req)) as Preset;
          if (!body || body.id !== id || typeof body.name !== 'string' || !isSettings(body.settings)) return send(res, 400, { error: 'Invalid preset' });
          if (id.startsWith('builtin-')) return send(res, 400, { error: 'Built-in presets cannot be changed' });
          return send(res, 200, store.savePreset(body));
        }
        if (resource === 'presets' && id && method === 'DELETE') {
          return store.deletePreset(id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Preset not found' });
        }
        if (resource === 'charts' && !id && method === 'GET') return send(res, 200, store.listCharts());
        if (resource === 'charts' && id && sub === 'revisions' && !subId && method === 'GET') return send(res, 200, store.chartRevisions(id));
        if (resource === 'charts' && id && method === 'GET') {
          const rev = sub === 'revisions' ? Number(subId) : undefined;
          const found = rev === undefined || Number.isInteger(rev) ? store.getChart(id, rev) : null;
          return found ? send(res, 200, found) : send(res, 404, { error: 'Chart not found' });
        }
        if (resource === 'charts' && id && !sub && method === 'PUT') {
          const body = (await readJson(req)) as { chart?: unknown; note?: unknown; baseRevision?: unknown } | null;
          const problems = chartProblems(body?.chart);
          if (!body || (body.chart as Chart | undefined)?.id !== id) problems.unshift('Body is not a chart for this id');
          if (typeof body?.note !== 'string' || !(body.baseRevision === null || Number.isInteger(body.baseRevision))) problems.unshift('A revision note and base revision are required');
          if (problems.length) return send(res, 400, { error: problems[0], problems });
          return send(res, 200, store.saveChart(body!.chart as Chart, (body!.note as string).trim(), body!.baseRevision as number | null));
        }
        if (resource === 'charts' && id && method === 'DELETE') {
          return store.deleteChart(id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Chart not found' });
        }
        if (resource === 'drills' && !id && method === 'POST') {
          const body = await readJson(req);
          if (!isDrillInput(body)) return send(res, 400, { error: 'Body is not a drill result' });
          return send(res, 200, store.recordDrillResult(body, randomUUID()));
        }
        if (resource === 'drills' && id === 'attempts' && !sub && method === 'GET') return send(res, 200, store.listAttempts());
        if (resource === 'drills' && id === 'attempts' && sub && method === 'GET') {
          const found = store.getAttempt(sub);
          return found ? send(res, 200, found) : send(res, 404, { error: 'Attempt not found' });
        }
        if (resource === 'drills' && id === 'attempts' && sub && !subId && method === 'PATCH') {
          const body = (await readJson(req)) as { archived?: unknown } | null;
          if (typeof body?.archived !== 'boolean') return send(res, 400, { error: 'Set archived to true or false' });
          const updated = store.setAttemptArchived(sub, body.archived);
          return updated ? send(res, 200, updated) : send(res, 404, { error: 'Attempt not found' });
        }
        if (resource === 'drills' && id === 'counts' && method === 'GET') return send(res, 200, store.drillCounts());
        if (resource === 'drills' && id === 'progress' && !sub && method === 'GET') return send(res, 200, store.drillProgress());
        if (resource === 'decisions' && !id && method === 'GET') return send(res, 200, store.listDecisions());
        return send(res, 404, { error: 'Unknown API route' });
      }
      // Static client with SPA fallback.
      let file = resolve(distDir, '.' + url.pathname);
      if (!file.startsWith(resolve(distDir) + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(distDir, 'index.html');
      if (!existsSync(file)) {
        res.writeHead(503, { 'Content-Type': 'text/plain' });
        return res.end('Client not built. Run "npm start" (or "npm run build") first.');
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } catch (e) {
      if (e instanceof ConflictError) return send(res, 409, { error: e.message });
      if (e instanceof NotFoundError) return send(res, 404, { error: e.message });
      if (e instanceof InvalidDrillError) return send(res, 400, { error: e.message });
      send(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.POKER_PORT ?? 5317);
  const store = new Store(dataFile);
  createApp(store).listen(port, '127.0.0.1', () => {
    console.log(`Poker Practice running at http://localhost:${port}`);
    console.log(`Data file: ${dataFile}`);
  });
  const shutdown = () => {
    store.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
