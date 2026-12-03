import { useEffect, useState } from 'react';
import type { Preset } from '../engine/types.ts';
import { formatBB } from '../engine/money.ts';
import { api, type HandSummary } from './api.ts';
import { navigate } from './App.tsx';

const STATUS_TEXT: Record<string, string> = { complete: '✔ Complete', partial: '◐ Partial', invalid: '✖ Needs fixing' };
const PAGE = 50;

type Filter = 'all' | 'logged' | 'practice' | 'tournament';
const FILTERS: [Filter, string][] = [['all', 'All'], ['logged', 'Logged'], ['practice', 'Practice'], ['tournament', 'Tournament']];
const kindOf = (h: HandSummary): Exclude<Filter, 'all'> => h.tournamentId ? 'tournament' : h.originKind === 'real' ? 'logged' : 'practice';

export function Library() {
  const [hands, setHands] = useState<HandSummary[] | null>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE);

  const load = () =>
    Promise.all([api.listHands(), api.listPresets()]).then(
      ([h, p]) => {
        setHands(h);
        setPresets(p);
      },
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  useEffect(() => {
    load();
  }, []);

  const remove = async (h: HandSummary) => {
    if (!confirm(`Delete "${h.label || h.stakes}"? It is hidden from the library; its saved revisions stay in the data file.`)) return;
    await api.deleteHand(h.id);
    load();
  };

  return (
    <div>
      <div className="toolbar">
        <h1>Hand library</h1>
        <span className="spacer" />
        <span className="muted">Log a hand:</span>
        <button type="button" className="primary" onClick={() => navigate('/new/builtin-cash')}>Cash</button>
        <button type="button" className="primary" onClick={() => navigate('/new/builtin-tournament')}>Tournament</button>
        {presets.some((p) => !p.builtIn) && (
          <select aria-label="Start from a saved preset" value="" onChange={(e) => e.target.value && navigate(`/new/${e.target.value}`)}>
            <option value="">From a saved preset…</option>
            {presets.filter((p) => !p.builtIn).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}
      </div>
      {error && <div className="alert error">Could not reach the local server: {error}</div>}
      {hands === null ? (
        <p>Loading…</p>
      ) : hands.length === 0 ? (
        <p className="muted">No hands yet. Choose Cash or Tournament to log the hand you want to study.</p>
      ) : (() => {
        const counts = new Map<Filter, number>([['all', hands.length]]);
        for (const h of hands) counts.set(kindOf(h), (counts.get(kindOf(h)) ?? 0) + 1);
        const matching = filter === 'all' ? hands : hands.filter((h) => kindOf(h) === filter);
        return <>
        <div className="row wrap filter-chips" role="group" aria-label="Show hands">
          {FILTERS.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} className={filter === key ? 'chip on' : 'chip'}
            onClick={() => { setFilter(key); setLimit(PAGE); }}>{label} <span className="muted">{counts.get(key) ?? 0}</span></button>)}
        </div>
        {matching.length === 0 ? <p className="muted">No hands of this kind yet.</p> : <table className="library">
          <thead>
            <tr><th>Played</th><th>Hand</th><th>Game · blinds</th><th>Hero</th><th>Status</th><th>Actions</th><th /></tr>
          </thead>
          <tbody>
            {matching.slice(0, limit).map((h) => (
              <tr key={h.id}>
                <td className="nowrap">{h.playedAt ?? 'unknown'}</td>
                <td>
                  <a href={`#/hand/${h.id}`}>{h.label || '(no label)'}</a>
                  {h.hasDecisionPoint && <span className="badge badge-dp" title="Has a marked decision point">◆ decision</span>}
                  {h.tournamentId ? <span className="badge">Tournament</span> : h.originKind === 'simulated' && <span className="badge" title="Simulated practice hand">practice vs {h.opponentTypes.join(', ')}</span>}
                  {h.originKind === 'practice' && <span className="badge">practice</span>}
                  {h.heroNet !== null && <span className={`badge ${h.heroNet >= 0 ? 'badge-dp' : 'badge-invalid'}`}>{h.heroNet >= 0 ? '+' : '−'}{formatBB(Math.abs(h.heroNet), h.bigBlind)}</span>}
                </td>
                <td className="small muted">{h.stakes}</td>
                <td className="nowrap">{h.heroPosition} · {h.heroCards}</td>
                <td className={`nowrap status-${h.status}`}>{STATUS_TEXT[h.status] ?? h.status}</td>
                <td>{h.actionCount}</td>
                <td className="nowrap row-buttons">
                  {!h.tournamentId && <button type="button" onClick={() => navigate(`/hand/${h.id}/edit`)}>Edit</button>}
                  {!h.tournamentId && <button type="button" onClick={() => remove(h)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>}
        {matching.length > limit && <button type="button" className="link-button" onClick={() => setLimit(limit + PAGE)}>
          Show {Math.min(PAGE, matching.length - limit)} more of {matching.length - limit} remaining
        </button>}
        </>;
      })()}
    </div>
  );
}

export function PresetsPage() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const load = () => api.listPresets().then(setPresets);
  useEffect(() => {
    load();
  }, []);
  return (
    <div>
      <div className="toolbar"><h1>Game presets</h1></div>
      <p className="muted">To save a preset, set up a hand and choose "Save these settings as a preset".</p>
      <table className="library">
        <thead><tr><th>Name</th><th>Players</th><th>Kind</th><th /></tr></thead>
        <tbody>
          {presets.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.settings.tableSize}</td>
              <td>{p.builtIn ? 'Built-in' : 'Saved'}</td>
              <td className="row-buttons">
                <button type="button" onClick={() => navigate(`/new/${p.id}`)}>Log a hand</button>
                {!p.builtIn && <button type="button" onClick={async () => { if (confirm(`Delete preset "${p.name}"?`)) { await api.deletePreset(p.id); load(); } }}>Delete</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
