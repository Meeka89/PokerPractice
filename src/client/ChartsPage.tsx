import { useEffect, useMemo, useState } from 'react';
import { matchChart, scenarioLabel, spotLabel, uncoveredReason, type ChartRevision, type ChartSpot, type Scenario, type SpotQuery } from '../engine/charts.ts';
import { formatBB, parseBigBlinds } from '../engine/money.ts';
import { preflopOrder } from '../engine/positions.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';

export function encodeSpot(spot: ChartSpot): string {
  return encodeURIComponent(JSON.stringify(spot));
}

function ProvenanceBadge({ kind }: { kind: string }) {
  return kind === 'starter'
    ? <span className="badge badge-starter" title="Illustrative starter range, not solver output">Illustrative starter</span>
    : <span className="badge">Custom</span>;
}
export { ProvenanceBadge };

/** Look up a spot, list every chart, and show which spots are uncovered. */
export function ChartsPage() {
  const [charts, setCharts] = useState<ChartRevision[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState({ gameType: 'cash' as 'cash' | 'tournament', tableSize: 6, heroPosition: 'BTN', scenario: 'vs-open' as Scenario, villainPosition: 'CO', depth: '100', openTo: '2.5', threeBetTo: '' });

  useEffect(() => {
    api.listCharts().then(setCharts, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const order = preflopOrder(q.tableSize);
  const all = useMemo(() => (charts ?? []).map((r) => r.chart), [charts]);
  const parse = (t: string) => {
    const r = parseBigBlinds(t);
    return r.ok ? r.units : null;
  };
  const query: SpotQuery = {
    gameType: q.gameType, tableSize: q.tableSize, heroPosition: q.heroPosition, scenario: q.scenario,
    villainPosition: q.scenario === 'open' ? null : q.villainPosition,
    depth: parse(q.depth),
    openTo: q.scenario === 'open' ? null : parse(q.openTo),
    threeBetTo: q.scenario === 'vs-3bet' ? parse(q.threeBetTo) : null,
  };
  const match = charts ? matchChart(all, query) : null;
  const villains = order.filter((p) => p !== q.heroPosition && (q.scenario === 'vs-open' ? order.indexOf(p) < order.indexOf(q.heroPosition) : order.indexOf(p) > order.indexOf(q.heroPosition)));
  const set = (patch: Partial<typeof q>) => setQ((prev) => ({ ...prev, ...patch }));
  const newSpot: ChartSpot | null = query.depth === null ? null : { ...query, depth: query.depth };

  const grouped = useMemo(() => {
    const groups = new Map<string, ChartRevision[]>();
    for (const r of charts ?? []) {
      const key = `${r.chart.spot.gameType === 'cash' ? 'Cash' : 'Tournament'} · ${r.chart.spot.tableSize}-max · ${formatBB(r.chart.spot.depth)}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()];
  }, [charts]);

  return (
    <div>
      <div className="toolbar">
        <h1>Reference charts</h1>
        <span className="spacer" />
        <button type="button" onClick={() => navigate('/drills')}>Drills</button>
      </div>
      {error && <div className="alert error">Could not load charts: {error}</div>}

      <section className="panel">
        <h2>Look up a spot</h2>
        <div className="form-grid">
          <label>Game
            <select value={q.gameType} onChange={(e) => {
              const gameType = e.target.value as 'cash' | 'tournament';
              set({ gameType, depth: gameType === 'cash' ? '100' : '25', openTo: gameType === 'cash' ? '2.5' : '2' });
            }}>
              <option value="cash">Cash</option>
              <option value="tournament">Tournament</option>
            </select>
          </label>
          <label>Players
            <select value={q.tableSize} onChange={(e) => set({ tableSize: Number(e.target.value), heroPosition: preflopOrder(Number(e.target.value)).at(-3) ?? 'BTN' })}>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>Situation
            <select value={q.scenario} onChange={(e) => set({ scenario: e.target.value as Scenario })}>
              {(['open', 'vs-open', 'vs-3bet'] as Scenario[]).map((s) => <option key={s} value={s}>{scenarioLabel(s)}</option>)}
            </select>
          </label>
          <label>Hero position
            <select value={q.heroPosition} onChange={(e) => set({ heroPosition: e.target.value })}>
              {order.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          {q.scenario !== 'open' && (
            <label>{q.scenario === 'vs-open' ? 'Opener' : '3-bettor'}
              <select value={villains.includes(q.villainPosition) ? q.villainPosition : ''} onChange={(e) => set({ villainPosition: e.target.value })}>
                <option value="">Choose…</option>
                {villains.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          )}
          <label>Effective stack (BB)
            <input value={q.depth} onChange={(e) => set({ depth: e.target.value })} />
          </label>
          {q.scenario !== 'open' && (
            <label>{q.scenario === 'vs-open' ? 'Open to (BB)' : 'Hero opened to (BB)'}
              <input value={q.openTo} onChange={(e) => set({ openTo: e.target.value })} />
            </label>
          )}
          {q.scenario === 'vs-3bet' && (
            <label>3-bet to (BB)
              <input value={q.threeBetTo} onChange={(e) => set({ threeBetTo: e.target.value })} />
            </label>
          )}
        </div>
        {charts && (match ? (
          <div className="alert ok lookup-result">
            <strong>{match.chart.name}</strong> — {spotLabel(match.chart.spot)}{' '}
            {match.depthDifference ? <span className="muted">(chart depth differs by {formatBB(Math.abs(match.depthDifference))})</span> : null}{' '}
            <button type="button" className="primary" onClick={() => navigate(`/charts/${match.chart.id}`)}>Open chart</button>{' '}
            <button type="button" onClick={() => navigate(`/drill/${match.chart.id}`)}>Drill it</button>
          </div>
        ) : (
          <div className="alert warning lookup-result">
            <strong>Uncovered spot.</strong> {uncoveredReason(all, query)}.{' '}
            {newSpot && <button type="button" onClick={() => navigate(`/charts/new?spot=${encodeSpot(newSpot)}`)}>Create a chart for this spot</button>}
          </div>
        ))}
      </section>

      <Coverage charts={charts ?? []} />

      {grouped.map(([group, revs]) => (
        <section className="panel" key={group}>
          <h2>{group}</h2>
          <table className="library">
            <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th>Revision</th><th /></tr></thead>
            <tbody>
              {revs.map((r) => (
                <tr key={r.chart.id}>
                  <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a></td>
                  <td>{spotLabel(r.chart.spot)}</td>
                  <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                  <td>rev {r.revision}{r.note ? <span className="muted"> · {r.note}</span> : null}</td>
                  <td className="row-buttons">
                    <button type="button" onClick={() => navigate(`/drill/${r.chart.id}`)}>Drill</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

/** Hero position × opponent position matrix; empty cells are uncovered spots. */
function Coverage({ charts }: { charts: ChartRevision[] }) {
  const configs = [...new Set(charts.map((r) => `${r.chart.spot.gameType}|${r.chart.spot.tableSize}|${r.chart.spot.depth}`))];
  const [config, setConfig] = useState<string | null>(null);
  const active = config ?? configs[0];
  if (!active) return null;
  const [gameType, size, depth] = active.split('|');
  const tableSize = Number(size);
  const order = preflopOrder(tableSize);
  const mine = charts.filter((r) => r.chart.spot.gameType === gameType && r.chart.spot.tableSize === tableSize && r.chart.spot.depth === Number(depth)).map((r) => r.chart);
  const base = { gameType: gameType as 'cash' | 'tournament', tableSize, depth: Number(depth), openTo: null, threeBetTo: null };
  const cell = (hero: string, scenario: Scenario, villain: string | null) => {
    const found = mine.filter((c) => c.spot.heroPosition === hero && c.spot.scenario === scenario && c.spot.villainPosition === villain);
    if (found.length) {
      return found.map((c) => <a key={c.id} href={`#/charts/${c.id}`} className="cov-link">{c.spot.scenario === 'open' ? 'Chart' : formatBB(c.spot.scenario === 'vs-open' ? c.spot.openTo ?? 0 : c.spot.threeBetTo ?? 0)}</a>);
    }
    const defaultOpen = gameType === 'cash' ? 250 : 200;
    const spot: ChartSpot = { ...base, heroPosition: hero, scenario, villainPosition: villain,
      openTo: scenario === 'open' ? null : defaultOpen, threeBetTo: scenario === 'vs-3bet' ? defaultOpen * 3 : null };
    return <a href={`#/charts/new?spot=${encodeSpot(spot)}`} className="cov-missing" title="Uncovered — create a chart">— uncovered</a>;
  };
  return (
    <section className="panel">
      <div className="row">
        <h2>Coverage</h2>
        <select aria-label="Coverage table" value={active} onChange={(e) => setConfig(e.target.value)}>
          {configs.map((c) => {
            const [g, s, d] = c.split('|');
            return <option key={c} value={c}>{g === 'cash' ? 'Cash' : 'Tournament'} {s}-max, {formatBB(Number(d))}</option>;
          })}
        </select>
      </div>
      <p className="muted small">Rows are the hero. "Facing an open" columns are the opener; "facing a 3-bet" columns are the 3-bettor. Links show the size covered.</p>
      <div className="coverage-wrap">
        <table className="coverage">
          <thead>
            <tr><th>Hero</th><th>Opening</th>{order.map((p) => <th key={p}>vs {p}</th>)}</tr>
          </thead>
          <tbody>
            {order.map((hero, hi) => (
              <tr key={hero}>
                <th>{hero}</th>
                <td>{hi === order.length - 1 ? <span className="muted">n/a</span> : cell(hero, 'open', null)}</td>
                {order.map((v, vi) => (
                  <td key={v}>
                    {v === hero ? '' : vi < hi
                      ? <span className="cov-cell"><span className="cov-kind">open</span>{cell(hero, 'vs-open', v)}</span>
                      : hi === order.length - 1 ? <span className="muted">n/a</span>
                      : <span className="cov-cell"><span className="cov-kind">3-bet</span>{cell(hero, 'vs-3bet', v)}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
