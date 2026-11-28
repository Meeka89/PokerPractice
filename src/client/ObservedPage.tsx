import { useEffect, useMemo, useState } from 'react';
import { matchChart, scenarioLabel, type Chart, type ChartRevision, type Scenario } from '../engine/charts.ts';
import type { PreflopDecision } from '../engine/decisions.ts';
import { formatBB } from '../engine/money.ts';
import { preflopOrder } from '../engine/positions.ts';
import type { HandClass } from '../engine/range.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { CALL_COLOR, FOLD_COLOR, RangeGrid } from './components/RangeGrid.tsx';

const ACTIONS = [
  { kind: 'fold', label: 'Fold', short: 'F', color: FOLD_COLOR },
  { kind: 'check', label: 'Check', short: 'X', color: '#6f8fb3' },
  { kind: 'call', label: 'Call / limp', short: 'C', color: CALL_COLOR },
  { kind: 'raise', label: 'Raise', short: 'R', color: '#f08c3a' },
] as const;

function actionText(d: PreflopDecision): string {
  if (d.action.kind === 'raise') return `Raise to ${formatBB(d.action.to ?? 0)}`;
  if (d.action.kind === 'call') return d.spot?.scenario === 'open' ? 'Limp' : 'Call';
  return d.action.kind === 'fold' ? 'Fold' : 'Check';
}

/**
 * What the player actually did in logged hands, by starting hand. This is
 * evidence only; the reference charts are separate and are not changed here.
 */
export function ObservedPage() {
  const [decisions, setDecisions] = useState<PreflopDecision[] | null>(null);
  const [charts, setCharts] = useState<ChartRevision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ origin: 'real', gameType: 'all', hero: 'all', scenario: 'all', villain: 'all', minDepth: '', maxDepth: '' });
  const [cell, setCell] = useState<HandClass | null>(null);

  useEffect(() => {
    Promise.all([api.listDecisions(), api.listCharts()]).then(([d, c]) => {
      setDecisions(d);
      setCharts(c);
    }, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const filtered = useMemo(() => (decisions ?? []).filter((d) => {
    if (f.origin !== 'all' && d.origin !== f.origin) return false;
    if (f.gameType !== 'all' && d.gameType !== f.gameType) return false;
    if (f.hero !== 'all' && d.heroPosition !== f.hero) return false;
    if (f.scenario === 'uncovered' ? d.spot !== null : f.scenario !== 'all' && d.spot?.scenario !== f.scenario) return false;
    if (f.villain !== 'all' && d.spot?.villainPosition !== f.villain) return false;
    const min = Number(f.minDepth) * 100;
    const max = Number(f.maxDepth) * 100;
    if (f.minDepth && (d.depth === null || d.depth < min)) return false;
    if (f.maxDepth && (d.depth === null || d.depth > max)) return false;
    return true;
  }), [decisions, f]);

  const byClass = useMemo(() => {
    const m = new Map<HandClass, PreflopDecision[]>();
    filtered.forEach((d) => d.handClass && m.set(d.handClass, [...(m.get(d.handClass) ?? []), d]));
    return m;
  }, [filtered]);
  const unknownCards = filtered.filter((d) => !d.handClass);

  if (error) return <div className="alert error">Could not load observed play: {error}</div>;
  if (!decisions) return <p>Loading…</p>;

  const positions = [...new Set(decisions.map((d) => d.heroPosition))];
  const villains = [...new Set(decisions.map((d) => d.spot?.villainPosition).filter((v): v is string => !!v))];
  const orderAll = preflopOrder(6);
  const sortPos = (a: string, b: string) => (orderAll.indexOf(a) + 99 * +(orderAll.indexOf(a) < 0)) - (orderAll.indexOf(b) + 99 * +(orderAll.indexOf(b) < 0));
  const set = (patch: Partial<typeof f>) => {
    setF((p) => ({ ...p, ...patch }));
    setCell(null);
  };
  const shown = cell ? byClass.get(cell) ?? [] : [];
  const all = charts.map((r) => r.chart);

  return (
    <div>
      <div className="toolbar"><h1>Observed play</h1></div>
      <p className="muted">
        What you actually did preflop in logged hands, by starting hand. It is evidence of your play, kept separate from the reference charts used to grade drills. A logged fold counts here like any other action.
      </p>
      <section className="panel">
        <div className="form-grid">
          <label>Hands
            <select value={f.origin} onChange={(e) => set({ origin: e.target.value })}>
              <option value="real">Real hands</option><option value="practice">Practice hands</option><option value="all">All logged hands</option>
            </select>
          </label>
          <label>Game
            <select value={f.gameType} onChange={(e) => set({ gameType: e.target.value })}>
              <option value="all">Any</option><option value="cash">Cash</option><option value="tournament">Tournament</option>
            </select>
          </label>
          <label>Hero position
            <select value={f.hero} onChange={(e) => set({ hero: e.target.value })}>
              <option value="all">Any</option>
              {positions.sort(sortPos).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Action faced
            <select value={f.scenario} onChange={(e) => set({ scenario: e.target.value })}>
              <option value="all">Any</option>
              {(['open', 'vs-open', 'vs-3bet'] as Scenario[]).map((s) => <option key={s} value={s}>{scenarioLabel(s)}</option>)}
              <option value="uncovered">Other (limped, multiway, 4-bet+)</option>
            </select>
          </label>
          <label>Opponent
            <select value={f.villain} onChange={(e) => set({ villain: e.target.value })}>
              <option value="all">Any</option>
              {villains.sort(sortPos).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Min depth (BB)<input value={f.minDepth} onChange={(e) => set({ minDepth: e.target.value })} placeholder="any" /></label>
          <label>Max depth (BB)<input value={f.maxDepth} onChange={(e) => set({ maxDepth: e.target.value })} placeholder="any" /></label>
        </div>
        <p className="muted small">{filtered.length} decision{filtered.length === 1 ? '' : 's'} match. {unknownCards.length ? `${unknownCards.length} have no recorded hero cards and are listed below the grid.` : ''}</p>
      </section>

      <div className="chart-grid-layout">
        <div>
          <div className="legend">
            {ACTIONS.map((a) => (
              <span key={a.kind} className="legend-item"><span className="swatch" style={{ background: a.color }} /> <strong>{a.short}</strong> {a.label}</span>
            ))}
            <span className="legend-item muted">Number = decisions</span>
          </div>
          <RangeGrid
            label="Observed play grid"
            selected={cell ? new Set([cell]) : undefined}
            onCell={(c) => setCell(c)}
            cell={(c) => {
              const ds = byClass.get(c) ?? [];
              if (!ds.length) return { background: 'transparent', text: '', title: 'no decisions', dim: true };
              let at = 0;
              const stops = ACTIONS.map((a) => {
                const share = (ds.filter((d) => d.action.kind === a.kind).length / ds.length) * 100;
                const s = share ? `${a.color} ${at}% ${at + share}%` : '';
                at += share;
                return s;
              }).filter(Boolean);
              const counts = ACTIONS.map((a) => [a.short, ds.filter((d) => d.action.kind === a.kind).length] as const).filter(([, n]) => n);
              return { background: `linear-gradient(to right, ${stops.join(', ')})`, text: String(ds.length), title: counts.map(([s, n]) => `${s} ${n}`).join(', ') };
            }}
          />
        </div>
        <div>
          <section className="panel">
            <h2>{cell ? `${cell}: ${shown.length} decision${shown.length === 1 ? '' : 's'}` : 'Select a hand'}</h2>
            {cell ? <DecisionTable decisions={shown} all={all} /> : <p className="muted">Click a cell to see the hands behind it.</p>}
          </section>
        </div>
      </div>
      {unknownCards.length > 0 && (
        <section className="panel">
          <h2>Decisions without recorded hero cards ({unknownCards.length})</h2>
          <DecisionTable decisions={unknownCards} all={all} />
        </section>
      )}
    </div>
  );
}

function DecisionTable({ decisions, all }: { decisions: PreflopDecision[]; all: Chart[] }) {
  const counts = new Map<string, number>();
  decisions.forEach((d) => counts.set(actionText(d), (counts.get(actionText(d)) ?? 0) + 1));
  return (
    <>
      <p className="small">{[...counts.entries()].map(([a, n]) => `${a}: ${n}`).join(' · ')}</p>
      <table className="library">
        <thead><tr><th>Hand</th><th>Played</th><th>Position</th><th>Faced</th><th>Depth</th><th>Action</th><th>Reference</th></tr></thead>
        <tbody>
          {decisions.map((d) => {
            const match = d.spot ? matchChart(all, d.spot) : null;
            return (
              <tr key={`${d.handId}-${d.actionIndex}`}>
                <td><a href={`#/hand/${d.handId}`}>{d.handLabel || '(no label)'}</a>{d.isDecisionPoint && <span className="badge badge-dp">◆</span>}{d.origin !== 'real' && <span className="badge">{d.origin}</span>}</td>
                <td className="nowrap">{d.playedAt ?? 'unknown'}</td>
                <td>{d.heroPosition}</td>
                <td>{d.situation}</td>
                <td>{d.depth === null ? 'unknown' : formatBB(d.depth)}</td>
                <td>{actionText(d)}</td>
                <td className="row-buttons">
                  {match ? (
                    <>
                      <button type="button" onClick={() => navigate(`/charts/${match.chart.id}${d.handClass ? `?hand=${d.handClass}` : ''}`)}>Chart</button>
                      <button type="button" onClick={() => navigate(`/drill/${match.chart.id}${d.handClass ? `?mode=selected&hands=${d.handClass}` : ''}`)}>Drill</button>
                    </>
                  ) : <span className="muted small">{d.spot ? 'no chart' : 'not charted'}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
