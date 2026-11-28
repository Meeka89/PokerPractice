import { useEffect, useMemo, useRef, useState } from 'react';
import type { DrillAttempt, DrillProgress } from '../engine/attempts.ts';
import { cardLabel } from '../engine/cards.ts';
import { spotLabel, type ChartRevision } from '../engine/charts.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { ProvenanceBadge } from './ChartsPage.tsx';
import { departureDrillPath, playableDrillCharts, randomDeparturePath, reviewableDepartures } from './departureReview.ts';

type ProgressCounts = Pick<DrillProgress, 'supported' | 'actionDepartures' | 'sizingDepartures'>;

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
const departureCount = (counts: ProgressCounts) => counts.actionDepartures + counts.sizingDepartures;
const decisionCount = (counts: ProgressCounts) => counts.supported + departureCount(counts);
const agreement = (counts: ProgressCounts) => decisionCount(counts) === 0 ? '—' : percent.format(counts.supported / decisionCount(counts));

function addCounts(left: ProgressCounts, right: ProgressCounts): ProgressCounts {
  return {
    supported: left.supported + right.supported,
    actionDepartures: left.actionDepartures + right.actionDepartures,
    sizingDepartures: left.sizingDepartures + right.sizingDepartures,
  };
}

const zeroCounts: ProgressCounts = { supported: 0, actionDepartures: 0, sizingDepartures: 0 };

export function DrillHistory() {
  const [attempts, setAttempts] = useState<DrillAttempt[] | null>(null);
  const [progress, setProgress] = useState<DrillProgress[]>([]);
  const [charts, setCharts] = useState<ChartRevision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DrillProgress | null>(null);
  const [departureType, setDepartureType] = useState('all');
  const [showArchive, setShowArchive] = useState(false);
  const [pendingArchive, setPendingArchive] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const departuresHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    Promise.all([api.listAttempts(), api.drillProgress(), api.listCharts()]).then(([a, p, ch]) => {
      setAttempts(a);
      setProgress(p);
      setCharts(ch);
    }, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const randomCharts = useMemo(() => playableDrillCharts(charts), [charts]);

  if (error) return <div className="alert error">Could not load drills: {error}</div>;
  if (!attempts) return <p>Loading…</p>;

  const current = new Map(charts.map((r) => [r.chart.id, r]));
  const overall = progress.reduce(addCounts, zeroCounts);
  const byChart = new Map<string, ProgressCounts>();
  for (const row of progress) {
    byChart.set(row.chartId, addCounts(byChart.get(row.chartId) ?? zeroCounts, row));
  }
  const unreviewed = attempts.filter((a) => !a.archivedAt);
  const departurePool = reviewableDepartures(unreviewed, randomCharts);
  const visibleAttempts = (showArchive ? attempts.filter((a) => a.archivedAt) : unreviewed).filter((a) =>
    (!selected || (a.chartId === selected.chartId && a.chartRevision === selected.chartRevision)) &&
    (departureType === 'all' || a.grade.departure === departureType));
  const reviewDepartures = (row: DrillProgress) => {
    setSelected(row);
    setDepartureType('all');
    setShowArchive(!unreviewed.some((a) => a.chartId === row.chartId && a.chartRevision === row.chartRevision));
    departuresHeading.current?.focus();
  };
  const setArchived = async (id: string, archived: boolean) => {
    setPendingArchive(id);
    setArchiveError(null);
    try {
      const updated = await api.setAttemptArchived(id, archived);
      setAttempts((previous) => previous?.map((a) => a.id === id ? updated : a) ?? null);
      departuresHeading.current?.focus();
    } catch (e) {
      setArchiveError(e instanceof Error ? e.message : String(e));
    } finally {
      setPendingArchive(null);
    }
  };
  const startRandom = () => {
    const pick = randomCharts[Math.floor(Math.random() * randomCharts.length)];
    if (pick) navigate(`/drill/${pick.chart.id}`);
  };
  const startRandomDeparture = () => {
    const path = randomDeparturePath(departurePool);
    if (path) navigate(path);
  };

  return (
    <div>
      <div className="toolbar"><h1>Drills</h1></div>

      <section className="panel">
        <h2>Random drill</h2>
        <p className="muted small">Pick a random spot from your available charts and deal any starting hand.</p>
        <button type="button" className="primary" disabled={randomCharts.length === 0} onClick={startRandom}>Start random drill</button>
      </section>

      <section className="panel">
        <h2>Random departure drill</h2>
        <p className="muted small">
          {departurePool.length === 0
            ? 'There are no unreviewed departures with a playable chart.'
            : 'Retry a random unreviewed hand. A chart-supported answer moves that departure to the archive.'}
        </p>
        <button type="button" className="primary" disabled={departurePool.length === 0} onClick={startRandomDeparture}>
          Start random departure drill
        </button>
      </section>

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
        <p className="muted small">Mark a departure reviewed to move it to the archive. Archived hands still count toward your progress.</p>
        {archiveError && <p role="alert" className="alert error">Could not update the departure. {archiveError}</p>}
        {attempts.length > 0 && (
          <div className="row drill-departure-filters">
            <div className="row" role="group" aria-label="Departure status">
              <button type="button" aria-pressed={!showArchive} onClick={() => setShowArchive(false)}>To review ({unreviewed.length})</button>
              <button type="button" aria-pressed={showArchive} onClick={() => setShowArchive(true)}>Archive ({attempts.length - unreviewed.length})</button>
            </div>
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
        {visibleAttempts.length === 0 ? <p className="muted">{showArchive ? 'No archived departures to show.' : 'No departures to review for this view.'}</p> : (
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
                      {now && <button type="button" onClick={() => navigate(departureDrillPath(a))}>Retry</button>}
                      <button type="button" disabled={pendingArchive !== null} onClick={() => setArchived(a.id, !a.archivedAt)}>
                        {pendingArchive === a.id ? 'Saving…' : a.archivedAt ? 'Restore to review' : 'Mark reviewed'}
                      </button>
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
        <p className="muted small">Hands played and departures include all revisions of each chart.</p>
        <table className="library">
          <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th>Hands played</th><th>Departures</th><th /></tr></thead>
          <tbody>
            {charts.map((r) => {
              const counts = byChart.get(r.chart.id) ?? zeroCounts;
              return (
                <tr key={r.chart.id}>
                  <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a> <span className="muted">rev {r.revision}</span></td>
                  <td>{spotLabel(r.chart.spot)}</td>
                  <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                  <td>{decisionCount(counts)}</td>
                  <td>{departureCount(counts)}</td>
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
    </div>
  );
}
