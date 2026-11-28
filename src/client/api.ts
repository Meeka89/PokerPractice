import type { HandRecord, Preset } from '../engine/types.ts';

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
};
