import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DealMode, DrillAttempt } from '../engine/attempts.ts';
import { cardLabel } from '../engine/cards.ts';
import { gradeAction, mixedClasses, sortOptions, spotLabel, type ChartRevision, type ChosenAction, type Grade } from '../engine/charts.ts';
import { buildDrillHand, dealCards, drillActionProblem, randomSeed, type DrillTable } from '../engine/drill.ts';
import { formatBB, parseBigBlinds } from '../engine/money.ts';
import { isHandClass, type HandClass } from '../engine/range.ts';
import { replayHand } from '../engine/replay.ts';
import type { Card } from '../engine/types.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { nextReviewCandidates, randomDeparturePath } from './departureReview.ts';
import { ProvenanceBadge } from './ChartsPage.tsx';
import { Table } from './components/Table.tsx';
import { optionStyles } from './components/RangeGrid.tsx';
import { decisionFacts } from './format.ts';

interface Deal {
  number: number;
  seed: number | null;
  cards: [Card, Card];
  table: DrillTable;
  mode: DealMode;
  retryOf: string | null;
}

interface Outcome {
  deal: Deal;
  grade: Grade;
  stored: 'saving' | 'attempt' | 'count' | 'failed';
  attemptId: string | null;
  reviewedAttemptIds: string[];
  error?: string;
}

function hashParams(): URLSearchParams {
  return new URLSearchParams(location.hash.split('?')[1] ?? '');
}

export function DrillPage({ chartId }: { chartId: string }) {
  const params = useMemo(hashParams, [chartId]);
  const randomReview = params.get('review') === 'random';
  const [rev, setRev] = useState<ChartRevision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<DealMode>(() => {
    const m = params.get('mode');
    return m === 'mixed' || m === 'selected' ? m : 'all';
  });
  const selectedHands = useMemo(() => (params.get('hands') ?? '').split(',').filter(isHandClass), [params]);
  const [deal, setDeal] = useState<Deal | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [recent, setRecent] = useState<Outcome[]>([]);
  const [raiseText, setRaiseText] = useState('');
  const [raiseError, setRaiseError] = useState<string | null>(null);
  const [sourceAttempt, setSourceAttempt] = useState<DrillAttempt | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const raiseRef = useRef<HTMLInputElement>(null);
  const dealNumber = useRef(0);

  const pool = useCallback((r: ChartRevision, m: DealMode): HandClass[] | null => {
    if (m === 'mixed') return mixedClasses(r.chart);
    if (m === 'selected') return selectedHands;
    return null;
  }, [selectedHands]);

  const dealNew = useCallback((r: ChartRevision, m: DealMode) => {
    const seed = randomSeed();
    const cards = dealCards(seed, pool(r, m));
    setDeal({ number: ++dealNumber.current, seed, cards, table: buildDrillHand(r.chart.spot, cards), mode: m, retryOf: null });
    setOutcome(null);
    setRaiseText('');
    setRaiseError(null);
  }, [pool]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await api.getChart(chartId);
        if (cancelled) return;
        setRev(r);
        const attemptId = params.get('attempt');
        if (attemptId) {
          const a = await api.getAttempt(attemptId);
          if (cancelled) return;
          if (a.chartId !== chartId) throw new Error('The saved departure belongs to another chart');
          setSourceAttempt(a);
          setDeal({ number: ++dealNumber.current, seed: a.seed, cards: a.cards, table: buildDrillHand(r.chart.spot, a.cards), mode: 'retry', retryOf: a.id });
        } else {
          dealNew(r, mode === 'mixed' && !mixedClasses(r.chart).length ? 'all' : mode);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once per chart; mode changes deal through their own handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartId]);

  const act = useCallback(async (action: ChosenAction) => {
    if (!rev || !deal || outcome) return;
    const problem = drillActionProblem(deal.table, action);
    if (problem) return setRaiseError(problem);
    const grade = gradeAction(rev.chart, deal.table.handClass, action);
    const pending: Outcome = { deal, grade, stored: 'saving', attemptId: null, reviewedAttemptIds: [] };
    // A fold the chart supports is instant: deal the next hand right away.
    const instant = action.kind === 'fold' && grade.supported && deal.mode !== 'retry';
    if (instant) dealNew(rev, deal.mode);
    else setOutcome(pending);
    let final: Outcome = pending;
    try {
      const res = await api.recordDrill({
        chartId: rev.chart.id, chartRevision: rev.revision, cards: deal.cards, action, seed: deal.seed, dealMode: deal.mode, retryOf: deal.retryOf,
      });
      final = { ...pending, grade: res.grade, stored: res.stored, attemptId: res.attemptId, reviewedAttemptIds: res.reviewedAttemptIds };
    } catch (e) {
      final = { ...pending, stored: 'failed', error: e instanceof Error ? e.message : String(e) };
    }
    setRecent((r) => [final, ...r].slice(0, 12));
    if (!instant) setOutcome(final);
  }, [rev, deal, outcome, dealNew]);

  const legal = deal?.table.legal;
  const options = rev ? sortOptions(rev.chart.options) : [];
  const chartRaises = deal ? options.filter((o) => o.kind === 'raise' && !drillActionProblem(deal.table, o)) : [];
  const submitRaise = () => {
    const r = parseBigBlinds(raiseText);
    if (!r.ok) return setRaiseError(r.error);
    act({ kind: 'raise', to: r.units });
  };

  const nextHand = async () => {
    if (!rev || !deal || loadingReview) return;
    if (!randomReview) {
      dealNew(rev, deal.mode === 'retry' ? mode : deal.mode);
      return;
    }
    const reviewRoute = location.hash;
    setLoadingReview(true);
    setReviewError(null);
    try {
      const [attempts, charts] = await Promise.all([api.listAttempts(), api.listCharts()]);
      const next = nextReviewCandidates(attempts, charts, [sourceAttempt?.id, deal.retryOf, outcome?.attemptId]);
      if (location.hash === reviewRoute) navigate(randomDeparturePath(next) ?? '/drills');
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingReview(false);
    }
  };

  const retry = () => {
    if (!deal || !outcome) return;
    setDeal({ ...deal, number: ++dealNumber.current, mode: 'retry', retryOf: deal.retryOf ?? outcome.attemptId });
    setOutcome(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey || !rev || !deal) return;
      const k = e.key.toLowerCase();
      if (outcome) {
        if (outcome.stored === 'saving' || loadingReview) return;
        if (k === 'enter' || k === 'n' || k === ' ') {
          e.preventDefault();
          void nextHand();
        } else if (k === 't') {
          retry();
        }
        return;
      }
      if (k === 'f' && legal?.canFold) act({ kind: 'fold', to: null });
      else if (k === 'x' && legal?.canCheck) act({ kind: 'check', to: null });
      else if (k === 'c' && legal?.canCall) act({ kind: 'call', to: null });
      else if (k === 'r') {
        e.preventDefault();
        raiseRef.current?.focus();
      } else if (/^[1-9]$/.test(k) && chartRaises[Number(k) - 1]) act({ kind: 'raise', to: chartRaises[Number(k) - 1].to });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (error) return <div className="alert error">Could not start the drill: {error}</div>;
  if (!rev || !deal || !legal) return <p>Dealing…</p>;

  const chart = rev.chart;
  const styles = optionStyles(chart.options, chart.spot);
  const frame = replayHand(deal.table.hand).frames.at(-1)!;
  const mixedCount = mixedClasses(chart).length;
  const saving = outcome?.stored === 'saving';
  const changeMode = (m: DealMode) => {
    setMode(m);
    dealNew(rev, m);
  };
  const departures = recent.filter((o) => !o.grade.supported).length;

  return (
    <div className="drill">
      <div className="toolbar">
        <h1>Drill: {chart.name} <ProvenanceBadge kind={chart.provenance.kind} /></h1>
        <span className="spacer" />
        <span className="muted">Chart revision {rev.revision}</span>
        <button type="button" onClick={() => navigate(`/charts/${chart.id}`)}>Open chart</button>
        <button type="button" onClick={() => navigate('/drills')}>Drill history</button>
      </div>
      <p className="muted">{spotLabel(chart.spot)}</p>
      {!randomReview && <div className="row wrap" role="radiogroup" aria-label="Which hands to deal">
        <span className="muted">Deal:</span>
        <label className="inline"><input type="radio" checked={mode === 'all'} disabled={saving} onChange={() => changeMode('all')} /> Any hand (fully random)</label>
        <label className="inline"><input type="radio" checked={mode === 'mixed'} disabled={saving || !mixedCount} onChange={() => changeMode('mixed')} /> Mixed-strategy hands only ({mixedCount})</label>
        {selectedHands.length > 0 && (
          <label className="inline"><input type="radio" checked={mode === 'selected'} disabled={saving} onChange={() => changeMode('selected')} /> Selected hands ({selectedHands.join(', ')})</label>
        )}
      </div>}
      {sourceAttempt && deal.mode === 'retry' && (
        <div className="alert decision">
          Retrying a saved attempt from {sourceAttempt.createdAt.slice(0, 10)} ({sourceAttempt.grade.chosenLabel} with {sourceAttempt.handClass},
          graded on revision {sourceAttempt.chartRevision}).
          {sourceAttempt.chartRevision !== rev.revision && ` The chart is now at revision ${rev.revision}; this retry is graded on revision ${rev.revision}.`}
        </div>
      )}

      <div className="replay-grid">
        <div>
          <Table state={frame.state} settings={deal.table.hand.settings} buttonSeat={deal.table.hand.buttonSeat} heroSeat={deal.table.heroSeat}
            board={[]} boardVisible={0} holeCards={deal.table.hand.holeCards} revealOpponents={false} pots={frame.pots} potTotal={frame.potTotal}
            motion={{ id: String(deal.number), step: 0 }} />
          {recent.length > 0 && (
            <section className="panel">
              <h2>This session <span className="muted">· {recent.length} recent, {departures} departure{departures === 1 ? '' : 's'}</span></h2>
              <ol className="recent-list">
                {recent.map((o, i) => (
                  <li key={i} className={o.grade.departure === 'sizing' ? 'status-partial' : o.grade.supported ? 'ok' : 'bad'}>
                    {o.grade.departure === 'sizing' ? '⚠ Sizing' : o.grade.supported ? '✓' : '✖'} {o.deal.cards.map(cardLabel).join(' ')} ({o.grade.handClass}): {o.grade.chosenLabel}
                    <span className="muted"> — chart: {o.grade.options.filter((x) => x.frequency > 0).map((x) => `${x.label} ${x.frequency}%`).join(', ')}</span>
                    {o.stored === 'attempt' && <span className={`badge ${o.grade.departure === 'sizing' ? 'status-partial' : 'badge-invalid'}`}>saved for review</span>}
                    {o.stored === 'failed' && <span className="badge badge-invalid">not saved: {o.error}</span>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <div>
          <section className="panel">
            <h2>Your hand: {deal.cards.map(cardLabel).join(' ')} <span className="muted">({deal.table.handClass})</span></h2>
            <div className="facts">
              {decisionFacts(frame.state, legal, deal.table.hand.settings, frame.potTotal).map((f) => (
                <div key={f.label} className="fact"><span className="fact-label">{f.label}</span><span className="fact-value">{f.value}</span></div>
              ))}
            </div>
            {!outcome ? (
              <>
                <div className="action-buttons">
                  {legal.canFold && <button type="button" className="act fold" onClick={() => act({ kind: 'fold', to: null })}><kbd>F</kbd> Fold</button>}
                  {legal.canCheck && <button type="button" className="act check" onClick={() => act({ kind: 'check', to: null })}><kbd>X</kbd> Check</button>}
                  {legal.canCall && <button type="button" className="act call" onClick={() => act({ kind: 'call', to: null })}>
                    <kbd>C</kbd> {chart.spot.scenario === 'open' ? 'Limp' : 'Call'} {formatBB(legal.toCall)}
                  </button>}
                  {chartRaises.map((o, i) => (
                    <button key={o.key} type="button" className="act raise" onClick={() => act({ kind: 'raise', to: o.to })}>
                      <kbd>{i + 1}</kbd> {styles.find((s) => s.key === o.key)?.label}
                    </button>
                  ))}
                </div>
                {legal.canAggress && <div className="aggress">
                  <label className="aggress-label"><kbd>R</kbd> Other raise to
                    <input ref={raiseRef} aria-label="Custom raise size in BB" value={raiseText} style={{ width: 80 }}
                      onChange={(e) => { setRaiseText(e.target.value); setRaiseError(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') submitRaise(); if (e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
                  </label>
                  <span className="unit">BB</span>
                  <button type="button" onClick={submitRaise} disabled={!raiseText.trim()}>Confirm raise</button>
                  <div className="muted small">Sizes the chart doesn't use count as a sizing departure.</div>
                  {raiseError && <div className="field-error">{raiseError}</div>}
                </div>}
              </>
            ) : (
              <>
                <Feedback outcome={outcome} rev={rev} styles={styles} nextLabel={randomReview ? 'Next random departure' : 'Next hand'}
                  loadingNext={loadingReview} onNext={nextHand} onRetry={retry} />
                {reviewError && <p role="alert" className="alert error">Could not load the review queue. {reviewError}</p>}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Feedback({ outcome, rev, styles, nextLabel, loadingNext, onNext, onRetry }: {
  outcome: Outcome; rev: ChartRevision; styles: ReturnType<typeof optionStyles>; nextLabel: string;
  loadingNext: boolean; onNext: () => void; onRetry: () => void;
}) {
  const g = outcome.grade;
  const saveMessage = {
    saving: 'Saving result…',
    attempt: 'This departure was saved as an attempt for review.',
    count: 'Added to your practice counts.',
    failed: `Save failed. ${outcome.error}`,
  }[outcome.stored];
  const busy = outcome.stored === 'saving' || loadingNext;
  return (
    <div className="feedback" role="status">
      <div className={`alert ${g.departure === 'sizing' ? 'warning' : g.supported ? 'ok' : 'error'}`}>
        <strong>{g.departure === 'sizing' ? '⚠ Sizing departure' : g.supported ? (g.mixed ? '✓ Supported (mixed strategy)' : '✓ Supported') : '✖ Action departure'}</strong>
        <div>{g.explanation}</div>
      </div>
      <table className="freq-table">
        <caption>{rev.chart.name}, revision {rev.revision}: frequencies for {g.handClass}</caption>
        <tbody>
          {g.options.map((o) => {
            const s = styles.find((x) => x.key === o.key);
            const chosen = o.label === g.chosenLabel;
            return (
              <tr key={o.key} className={chosen ? 'chosen' : ''}>
                <th scope="row"><span className="swatch" style={{ background: s?.color }} aria-hidden="true" /> {s?.short} {o.label}</th>
                <td className="bar-cell"><span className="bar" style={{ width: `${o.frequency}%`, background: s?.color }} /></td>
                <td>{o.frequency}%{o.frequency > 0 ? ' · supported' : ''}{chosen ? ' ← you' : ''}</td>
              </tr>
            );
          })}
          {!g.options.some((o) => o.label === g.chosenLabel) && (
            <tr className="chosen"><th scope="row">{g.chosenLabel}</th><td /><td>not in this chart (0%) ← you</td></tr>
          )}
        </tbody>
      </table>
      <p className="muted small">
        Source: {rev.chart.provenance.note}{' '}
        {saveMessage}
        {outcome.reviewedAttemptIds.length > 0 && (outcome.reviewedAttemptIds.length === 1
          ? ' The departure for this hand was marked reviewed and moved to the archive.'
          : ` ${outcome.reviewedAttemptIds.length} departures for this hand were marked reviewed and moved to the archive.`)}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={busy} onClick={onNext}><kbd>Enter</kbd> {loadingNext ? 'Loading…' : nextLabel}</button>
        <button type="button" disabled={busy} onClick={onRetry}><kbd>T</kbd> Retry this hand</button>
      </div>
    </div>
  );
}
