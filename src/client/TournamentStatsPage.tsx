import { useEffect, useMemo, useState } from 'react';
import { formatDollars } from '../engine/money.ts';
import { groupStats, overallStats, type EventStats, type Period } from '../engine/tournamentStats.ts';
import { api } from './api.ts';
import { PeriodChart } from './components/PeriodChart.tsx';

const PERIODS: [Period, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month']];
const PERIOD_KEY = 'poker-practice.stats-period';
const percent = (value: number) => `${Math.round(value)}%`;
const signedPercent = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value))}%`;
const money = (cents: number) => `${cents < 0 ? '−' : ''}${formatDollars(Math.abs(Math.round(cents)))}`;
const rateText = (tally: { graded: number; agreed: number; rate: number | null }) =>
  tally.rate === null ? '—' : `${percent(tally.rate)} (${tally.agreed} of ${tally.graded})`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;

/** Tournament results and decision quality, grouped by day, week or month. */
export default function TournamentStatsPage() {
  const [rows, setRows] = useState<EventStats[] | null>(null);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState<Period>(() => {
    try {
      const saved = localStorage.getItem(PERIOD_KEY);
      return saved === 'week' || saved === 'month' ? saved : 'day';
    } catch { return 'day'; }
  });
  const [buyIn, setBuyIn] = useState<number | 'all'>('all');
  useEffect(() => {
    api.tournamentStats().then(setRows, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  const choosePeriod = (next: Period) => {
    setPeriod(next);
    try { localStorage.setItem(PERIOD_KEY, next); } catch { /* Remembering the grouping is a convenience only. */ }
  };

  const buyIns = useMemo(() => [...new Set((rows ?? []).map((row) => row.buyIn))].sort((a, b) => a - b), [rows]);
  const selected = useMemo(() => (rows ?? []).filter((row) => buyIn === 'all' || row.buyIn === buyIn), [rows, buyIn]);
  const periods = useMemo(() => groupStats(selected, period), [selected, period]);
  const overall = useMemo(() => overallStats(selected), [selected]);

  if (error) return <div className="alert error">Could not load tournament stats: {error}</div>;
  if (!rows) return <p>Loading…</p>;
  if (!rows.length) return <div><div className="toolbar"><h1>Tournament stats</h1></div>
    <p className="muted">Play a tournament to see results and decision trends here. <a href="#/play/tournaments">Start one</a>.</p></div>;

  const labels = periods.map((p) => p.label);
  const pick = <T,>(fn: (p: typeof periods[number]) => T) => periods.map(fn);
  const events = [...selected].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="tournament-stats">
      <div className="toolbar"><h1>Tournament stats</h1></div>
      <div className="row wrap filter-chips" role="group" aria-label="Group by">
        {PERIODS.map(([key, label]) => (
          <button key={key} type="button" className={period === key ? 'chip on' : 'chip'} aria-pressed={period === key} onClick={() => choosePeriod(key)}>{label}</button>
        ))}
        <label className="inline small muted">Buy-in
          <select value={buyIn} onChange={(e) => setBuyIn(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
            <option value="all">All</option>
            {buyIns.map((amount) => <option key={amount} value={amount}>{formatDollars(amount)}</option>)}
          </select>
        </label>
      </div>

      <section className="panel" aria-label="Totals">
        <div className="status-strip">
          <span><span className="strip-label">Events</span><strong>{overall.events}</strong>{overall.finished < overall.events ? <span className="muted"> ({overall.finished} finished)</span> : null}</span>
          <span><span className="strip-label">Buy-ins</span><strong>{formatDollars(overall.buyIns)}</strong></span>
          <span><span className="strip-label">Profit</span><strong>{money(overall.profit)}</strong></span>
          <span><span className="strip-label">ROI</span><strong>{overall.roi === null ? '—' : signedPercent(overall.roi)}</strong></span>
          <span><span className="strip-label">Cashed</span><strong>{overall.cashRate === null ? '—' : percent(overall.cashRate)}</strong></span>
          <span><span className="strip-label">Beat the field</span><strong>{overall.beatField === null ? '—' : percent(overall.beatField)}</strong></span>
          <span><span className="strip-label">Preflop</span><strong>{rateText(overall.preflop)}</strong></span>
          <span><span className="strip-label">Postflop</span><strong>{rateText(overall.postflop)}</strong></span>
        </div>
      </section>

      <div className="stats-grid">
        <PeriodChart title="Return on investment" labels={labels} format={signedPercent}
          note="Profit over buy-ins for the events that finished in each period, and the running total."
          series={[
            { name: 'ROI in the period', kind: 'bar', color: 'var(--series-1)', values: pick((p) => p.roi) },
            { name: 'Running ROI', kind: 'line', color: 'var(--series-2)', values: pick((p) => p.cumulativeRoi) },
          ]}
          detail={(i) => [`Profit ${money(periods[i].profit)} · running ${money(periods[i].cumulativeProfit)}`, `${periods[i].finished} finished of ${periods[i].events} started`]} />
        <PeriodChart title="Buy-ins and prizes" labels={labels} format={(v) => formatDollars(Math.round(v))}
          note="Buy-ins for every event started in the period; prizes from the events that finished."
          series={[
            { name: 'Buy-ins', kind: 'bar', color: 'var(--series-1)', values: pick((p) => p.buyIns) },
            { name: 'Prizes', kind: 'bar', color: 'var(--series-2)', values: pick((p) => p.prizes) },
          ]}
          detail={(i) => [`${periods[i].events} ${periods[i].events === 1 ? 'event' : 'events'}`]} />
        <PeriodChart title="Preflop accuracy" labels={labels} format={percent} domain={[0, 100]}
          note="Share of your chart-graded preflop decisions the chart supports, either side of a mix included."
          series={[{ name: 'Supported by the chart', kind: 'line', color: 'var(--series-1)', values: pick((p) => p.preflop.rate) }]}
          detail={(i) => [`${periods[i].preflop.agreed} of ${periods[i].preflop.graded} decisions`]} />
        <PeriodChart title="Postflop accuracy" labels={labels} format={percent} domain={[0, 100]}
          note="Calls and folds where calling would close the action heads-up: a call agrees when the estimate says calling is worth at least folding. Payout EV decides when it was recorded, chip EV otherwise. Samples are small."
          series={[{ name: 'Agreed with the estimate', kind: 'line', color: 'var(--series-1)', values: pick((p) => p.postflop.rate) }]}
          detail={(i) => [`${periods[i].postflop.agreed} of ${periods[i].postflop.graded} decisions`]} />
        <PeriodChart title="Placement" labels={labels} format={percent} domain={[0, 100]}
          note="How much of the field you finished ahead of (1st is 100%, last is 0%), averaged over finished events, and how often you cashed."
          series={[
            { name: 'Beat the field', kind: 'line', color: 'var(--series-1)', values: pick((p) => p.beatField) },
            { name: 'Cash rate', kind: 'line', color: 'var(--series-2)', values: pick((p) => p.cashRate) },
          ]}
          detail={(i) => [`${periods[i].finished} finished ${periods[i].finished === 1 ? 'event' : 'events'}`]} />
      </div>

      <details className="panel">
        <summary>By {period} <span className="muted">· {periods.length}</span></summary>
        <div className="coverage-wrap">
          <table className="library">
            <thead><tr><th>Period</th><th>Events</th><th>Buy-ins</th><th>Prizes</th><th>Profit</th><th>ROI</th><th>Running ROI</th><th>Beat the field</th><th>Cashed</th><th>Preflop</th><th>Postflop</th></tr></thead>
            <tbody>{periods.map((p) => (
              <tr key={p.key}>
                <th scope="row">{p.label}</th><td>{p.events}</td><td>{formatDollars(p.buyIns)}</td><td>{formatDollars(p.prizes)}</td>
                <td>{money(p.profit)}</td><td>{p.roi === null ? '—' : signedPercent(p.roi)}</td><td>{p.cumulativeRoi === null ? '—' : signedPercent(p.cumulativeRoi)}</td>
                <td>{p.beatField === null ? '—' : percent(p.beatField)}</td><td>{p.cashRate === null ? '—' : percent(p.cashRate)}</td>
                <td>{rateText(p.preflop)}</td><td>{rateText(p.postflop)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>

      <details className="panel">
        <summary>Events <span className="muted">· {events.length}</span></summary>
        <div className="coverage-wrap">
          <table className="library">
            <thead><tr><th>Event</th><th>Started</th><th>Buy-in</th><th>Finish</th><th>Beat the field</th><th>Profit</th><th>Preflop</th><th>Postflop</th></tr></thead>
            <tbody>{events.map((row) => (
              <tr key={row.id}>
                <th scope="row"><a href={`#/play/tournaments/${row.id}`}>{row.name}</a></th>
                <td className="nowrap">{new Date(row.createdAt).toLocaleDateString()}</td>
                <td>{formatDollars(row.buyIn)}</td>
                <td className="nowrap">{row.place === null ? 'In progress' : `${row.tied > 1 ? 'Tied ' : ''}${ordinal(row.place)} of ${row.entries}`}</td>
                <td>{row.beatField === null ? '—' : percent(row.beatField)}</td>
                <td>{row.prize === null ? '—' : money(row.prize - row.buyIn)}</td>
                <td>{row.preflop.graded ? `${row.preflop.agreed}/${row.preflop.graded}` : '—'}</td>
                <td>{row.postflop.graded ? `${row.postflop.agreed}/${row.postflop.graded}` : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
