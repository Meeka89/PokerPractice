import { useEffect, useMemo, useState } from 'react';
import type { DrillAttempt, DrillCount } from '../engine/attempts.ts';
import { cardLabel } from '../engine/cards.ts';
import { spotLabel, type ChartRevision } from '../engine/charts.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { ProvenanceBadge } from './ChartsPage.tsx';

export function DrillHistory() {
  const [attempts, setAttempts] = useState<DrillAttempt[] | null>(null);
  const [counts, setCounts] = useState<DrillCount[]>([]);
  const [charts, setCharts] = useState<ChartRevision[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listAttempts(), api.drillCounts(), api.listCharts()]).then(([a, c, ch]) => {
      setAttempts(a);
      setCounts(c);
      setCharts(ch);
    }, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const current = useMemo(() => new Map(charts.map((r) => [r.chart.id, r])), [charts]);
  const perChart = useMemo(() => {
    const m = new Map<string, { supported: number; departures: number; revisions: Set<number> }>();
    const get = (id: string) => m.get(id) ?? m.set(id, { supported: 0, departures: 0, revisions: new Set() }).get(id)!;
    counts.forEach((c) => {
      const e = get(c.chartId);
      e.supported += c.count;
      e.revisions.add(c.chartRevision);
    });
    (attempts ?? []).forEach((a) => {
      const e = get(a.chartId);
      e.departures += 1;
      e.revisions.add(a.chartRevision);
    });
    return m;
  }, [counts, attempts]);

  if (error) return <div className="alert error">Could not load drills: {error}</div>;
  if (!attempts) return <p>Loading…</p>;

  return (
    <div>
      <div className="toolbar"><h1>Drills</h1></div>

      <section className="panel">
        <h2>Start a drill</h2>
        <p className="muted small">Hands are dealt fully at random unless you choose mixed or selected hands on the drill page. A fold the chart supports deals the next hand right away.</p>
        <table className="library">
          <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th>Decisions so far</th><th /></tr></thead>
          <tbody>
            {charts.map((r) => {
              const stats = perChart.get(r.chart.id);
              return (
                <tr key={r.chart.id}>
                  <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a> <span className="muted">rev {r.revision}</span></td>
                  <td>{spotLabel(r.chart.spot)}</td>
                  <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                  <td>{stats ? `${stats.supported + stats.departures} (${stats.departures} departure${stats.departures === 1 ? '' : 's'})` : '—'}</td>
                  <td className="row-buttons">
                    <button type="button" onClick={() => navigate(`/drill/${r.chart.id}`)}>Drill</button>
                    <button type="button" onClick={() => navigate(`/drill/${r.chart.id}?mode=mixed`)}>Mixed hands</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Saved departures</h2>
        <p className="muted small">Each attempt keeps the chart revision and frequencies it was graded against, even after the chart changes.</p>
        {attempts.length === 0 ? <p className="muted">No departures saved yet.</p> : (
          <table className="library">
            <thead><tr><th>When</th><th>Chart</th><th>Hand</th><th>You</th><th>Chart said (at that revision)</th><th>Type</th><th /></tr></thead>
            <tbody>
              {attempts.map((a) => {
                const now = current.get(a.chartId);
                return (
                  <tr key={a.id}>
                    <td className="nowrap">{a.createdAt.slice(0, 16).replace('T', ' ')}{a.retryOf ? <span className="badge">retry</span> : null}</td>
                    <td>
                      {a.chartName} <span className="muted">rev {a.chartRevision}</span>
                      {now && now.revision !== a.chartRevision && <span className="badge" title="The chart has changed since this attempt">now rev {now.revision}</span>}
                      {!now && <span className="badge">chart deleted</span>}
                    </td>
                    <td className="nowrap">{a.cards.map(cardLabel).join(' ')} <span className="muted">({a.handClass})</span></td>
                    <td>{a.grade.chosenLabel}</td>
                    <td>{a.grade.options.filter((o) => o.frequency > 0).map((o) => `${o.label} ${o.frequency}%`).join(', ')}</td>
                    <td className="status-invalid">{a.grade.departure === 'sizing' ? 'Sizing' : 'Action'}</td>
                    <td className="row-buttons">
                      {now && <button type="button" onClick={() => navigate(`/drill/${a.chartId}?attempt=${a.id}`)}>Retry</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
