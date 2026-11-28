import { useEffect, useRef, useState } from 'react';
import type { DrillAttempt, DrillProgress } from '../engine/attempts.ts';
import { cardLabel } from '../engine/cards.ts';
import { spotLabel, type ChartRevision } from '../engine/charts.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { ProvenanceBadge } from './ChartsPage.tsx';

type ProgressCounts = Pick<DrillProgress, 'supported' | 'actionDepartures' | 'sizingDepartures'>;

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
const decisionCount = (counts: ProgressCounts) => counts.supported + counts.actionDepartures + counts.sizingDepartures;
const agreement = (counts: ProgressCounts) => decisionCount(counts) === 0 ? '—' : percent.format(counts.supported / decisionCount(counts));

export function DrillHistory() {
  const [attempts, setAttempts] = useState<DrillAttempt[] | null>(null);
  const [progress, setProgress] = useState<DrillProgress[]>([]);
  const [charts, setCharts] = useState<ChartRevision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DrillProgress | null>(null);
  const [departureType, setDepartureType] = useState('all');
  const departuresHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    Promise.all([api.listAttempts(), api.drillProgress(), api.listCharts()]).then(([a, p, ch]) => {
      setAttempts(a);
      setProgress(p);
      setCharts(ch);
    }, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) return <div className="alert error">Could not load drills: {error}</div>;
  if (!attempts) return <p>Loading…</p>;

  const current = new Map(charts.map((r) => [r.chart.id, r]));
  const overall = progress.reduce((total, row) => ({
    supported: total.supported + row.supported,
    actionDepartures: total.actionDepartures + row.actionDepartures,
    sizingDepartures: total.sizingDepartures + row.sizingDepartures,
  }), { supported: 0, actionDepartures: 0, sizingDepartures: 0 });
  const visibleAttempts = attempts.filter((a) =>
    (!selected || (a.chartId === selected.chartId && a.chartRevision === selected.chartRevision)) &&
    (departureType === 'all' || a.grade.departure === departureType));
  const reviewDepartures = (row: DrillProgress) => {
    setSelected(row);
    setDepartureType('all');
    departuresHeading.current?.focus();
  };

  return (
    <div>
      <div className="toolbar"><h1>Drills</h1></div>

      <section className="panel">
        <h2>Drill progress</h2>
        <p className="muted small">Chart agreement is the share of saved decisions that the chart supports. Each action with a positive frequency counts, including either side of a mixed strategy.</p>
        <div className="facts drill-progress-summary">
          <div className="fact"><span className="fact-label">Chart agreement</span><strong>{agreement(overall)}</strong></div>
          <div className="fact"><span className="fact-label">Decisions</span><strong>{decisionCount(overall)}</strong></div>
          <div className="fact"><span className="fact-label">Action departures</span><strong>{overall.actionDepartures}</strong></div>
          <div className="fact"><span className="fact-label">Sizing departures</span><strong>{overall.sizingDepartures}</strong></div>
        </div>
        {progress.length === 0 ? <p className="muted">Complete a drill decision to see your progress here.</p> : (
          <table className="library" aria-label="Progress by spot and chart revision">
            <thead><tr><th>Chart</th><th>Spot</th><th>Revision</th><th>Agreement</th><th>Decisions</th><th>Action departures</th><th>Sizing departures</th><th /></tr></thead>
            <tbody>
              {progress.map((row) => (
                <tr key={`${row.chartId}:${row.chartRevision}`}>
                  <th scope="row">{row.chartName}</th>
                  <td>{spotLabel(row.spot)}</td>
                  <td>{row.chartRevision}</td>
                  <td className="nowrap">{agreement(row)} <span className="muted">({row.supported}/{decisionCount(row)})</span></td>
                  <td>{decisionCount(row)}</td>
                  <td>{row.actionDepartures}</td>
                  <td>{row.sizingDepartures}</td>
                  <td>{(row.actionDepartures > 0 || row.sizingDepartures > 0) && (
                    <button type="button" onClick={() => reviewDepartures(row)}>Review departures</button>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <h2 ref={departuresHeading} tabIndex={-1}>Saved departures</h2>
        <p className="muted small">Each attempt keeps the chart revision and frequencies it was graded against, even after the chart changes.</p>
        {attempts.length > 0 && (
          <div className="row drill-departure-filters">
            {selected && (
              <>
                <span>{selected.chartName}, revision {selected.chartRevision}</span>
                <button type="button" onClick={() => setSelected(null)}>Show all spots</button>
              </>
            )}
            <label className="inline">Departure type
              <select value={departureType} onChange={(e) => setDepartureType(e.target.value)}>
                <option value="all">All types</option>
                <option value="action">Action</option>
                <option value="sizing">Sizing</option>
              </select>
            </label>
          </div>
        )}
        {visibleAttempts.length === 0 ? <p className="muted">{attempts.length ? 'No departures match these filters.' : 'No departures saved yet.'}</p> : (
          <table className="library">
            <thead><tr><th>When</th><th>Chart</th><th>Hand</th><th>You</th><th>Chart said (at that revision)</th><th>Type</th><th /></tr></thead>
            <tbody>
              {visibleAttempts.map((a) => {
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

      <section className="panel">
        <h2>Start a drill</h2>
        <p className="muted small">Hands are dealt fully at random unless you choose mixed or selected hands on the drill page. A fold the chart supports deals the next hand right away.</p>
        <table className="library">
          <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th /></tr></thead>
          <tbody>
            {charts.map((r) => (
              <tr key={r.chart.id}>
                <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a> <span className="muted">rev {r.revision}</span></td>
                <td>{spotLabel(r.chart.spot)}</td>
                <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                <td className="row-buttons">
                  <button type="button" onClick={() => navigate(`/drill/${r.chart.id}`)}>Drill</button>
                  <button type="button" onClick={() => navigate(`/drill/${r.chart.id}?mode=mixed`)}>Mixed hands</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
