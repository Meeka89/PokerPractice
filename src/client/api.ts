import type { HandRecord, Preset } from '../engine/types.ts';
import type { Chart, ChartRevision } from '../engine/charts.ts';
import type { DrillAttempt, DrillProgress, DrillResult, DrillResultInput } from '../engine/attempts.ts';
import type { PreflopDecision } from '../engine/decisions.ts';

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

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `${res.status} ${res.statusText}`);
  return data as T;
}

export const api = {
  listHands: () => request<HandSummary[]>('GET', '/api/hands'),
  getHand: (id: string) => request<{ hand: HandRecord; revision: number }>('GET', `/api/hands/${encodeURIComponent(id)}`),
  saveHand: (hand: HandRecord) => request<{ hand: HandRecord; revision: number }>('PUT', `/api/hands/${encodeURIComponent(hand.id)}`, hand),
  deleteHand: (id: string) => request<{ ok: true }>('DELETE', `/api/hands/${encodeURIComponent(id)}`),
  listPresets: () => request<Preset[]>('GET', '/api/presets'),
  savePreset: (p: Preset) => request<Preset>('PUT', `/api/presets/${encodeURIComponent(p.id)}`, p),
  deletePreset: (id: string) => request<{ ok: true }>('DELETE', `/api/presets/${encodeURIComponent(id)}`),
  listCharts: () => request<ChartRevision[]>('GET', '/api/charts'),
  getChart: (id: string, revision?: number) =>
    request<ChartRevision>('GET', `/api/charts/${encodeURIComponent(id)}${revision === undefined ? '' : `/revisions/${revision}`}`),
  chartRevisions: (id: string) => request<{ revision: number; savedAt: string; note: string }[]>('GET', `/api/charts/${encodeURIComponent(id)}/revisions`),
  saveChart: (chart: Chart, note: string, baseRevision: number | null) =>
    request<ChartRevision>('PUT', `/api/charts/${encodeURIComponent(chart.id)}`, { chart, note, baseRevision }),
  deleteChart: (id: string) => request<{ ok: true }>('DELETE', `/api/charts/${encodeURIComponent(id)}`),
  recordDrill: (input: DrillResultInput) => request<DrillResult>('POST', '/api/drills', input),
  listAttempts: () => request<DrillAttempt[]>('GET', '/api/drills/attempts'),
  getAttempt: (id: string) => request<DrillAttempt>('GET', `/api/drills/attempts/${encodeURIComponent(id)}`),
  setAttemptArchived: (id: string, archived: boolean) =>
    request<DrillAttempt>('PATCH', `/api/drills/attempts/${encodeURIComponent(id)}`, { archived }),
  drillProgress: () => request<DrillProgress[]>('GET', '/api/drills/progress'),
  listDecisions: () => request<PreflopDecision[]>('GET', '/api/decisions'),
};
