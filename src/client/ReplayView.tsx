import { useEffect, useMemo, useState } from 'react';
import { formatBB, stakesLabel } from '../engine/money.ts';
import { replayHand } from '../engine/replay.ts';
import type { HandRecord } from '../engine/types.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { Table } from './components/Table.tsx';
import { decisionFacts, fmtFor } from './format.ts';

export function ReplayView({ handId }: { handId: string }) {
  const [hand, setHand] = useState<HandRecord | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    api.getHand(handId).then(
      (r) => {
        setHand(r.hand);
        setRevision(r.revision);
      },
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, [handId]);

  const rep = useMemo(() => (hand ? replayHand(hand, fmtFor(hand.settings)) : null), [hand]);
  const frames = rep?.frames ?? [];
  const last = frames.length - 1;

  const decisionFrame = useMemo(() => {
    if (!hand || hand.decisionPoint === null || !rep) return null;
    const at = frames.findIndex((f) => f.actionIndex === hand.decisionPoint);
    return at > 0 ? at - 1 : last;
  }, [hand, rep, frames, last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (last < 0) return;
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(last, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      else if (e.key === 'Home') setIndex(0);
      else if (e.key === 'End') setIndex(last);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  if (error) return <div className="alert error">Could not load hand: {error}</div>;
  if (!hand || !rep) return <p>Loading…</p>;
  if (!rep.frames.length) {
    return (
      <div>
        <div className="alert error">This hand's setup is incomplete: {rep.setupErrors.join('; ')}</div>
        <button type="button" onClick={() => navigate(`/hand/${hand.id}/edit`)}>Edit hand</button>
      </div>
    );
  }

  const frame = frames[Math.max(0, Math.min(index, last))];
  const settings = hand.settings;
  const bb = settings.blinds.bb;
  const atEnd = index >= last;
  const showdown = frame.state.phase === 'showdown';
  const invalid = rep.actions.find((a) => a.status !== 'ok');

  return (
    <div className="replay">
      <div className="toolbar">
        <h1>
          {hand.label || 'Hand replay'} <span className="muted">· {stakesLabel(settings)} · {hand.playedAt ?? 'date unknown'} · rev {revision}</span>
        </h1>
        <span className="spacer" />
        <button type="button" onClick={() => navigate(`/hand/${hand.id}/edit`)}>Edit hand</button>
      </div>
      <div className="replay-grid">
        <div>
          <Table state={frame.state} settings={settings} buttonSeat={hand.buttonSeat} heroSeat={hand.heroSeat} board={hand.board} boardVisible={frame.boardVisible}
            holeCards={hand.holeCards} revealOpponents={reveal || showdown} pots={frame.pots} potTotal={frame.potTotal} />
          <div className="replay-controls">
            <button type="button" onClick={() => setIndex(0)} disabled={index === 0} aria-label="First step">⏮</button>
            <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="Previous step">◀ Back</button>
            <span className="step-count">Step {index + 1} of {frames.length}</span>
            <button type="button" onClick={() => setIndex(index + 1)} disabled={atEnd} aria-label="Next step">Next ▶</button>
            <button type="button" onClick={() => setIndex(last)} disabled={atEnd} aria-label="Last step">⏭</button>
            {decisionFrame !== null && <button type="button" className="decision-btn" onClick={() => setIndex(decisionFrame)}>◆ Go to decision point</button>}
            <label className="inline">
              <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} /> Show recorded opponent cards
            </label>
          </div>
          <p className="muted small">Arrow keys step through the hand. Board cards appear only when their street is dealt.</p>
        </div>
        <div>
          <section className="panel">
            <h2>{frame.label}</h2>
            {index === decisionFrame && <div className="alert decision">◆ Decision point: the hero acts here.</div>}
            {frame.legal ? (
              <div className="facts">
                {decisionFacts(frame.state, frame.legal, settings, frame.potTotal).map((f) => (
                  <div key={f.label} className="fact"><span className="fact-label">{f.label}</span><span className="fact-value">{f.value}</span></div>
                ))}
              </div>
            ) : (
              <p className="muted">No one to act.</p>
            )}
            {atEnd && rep.unrecordedRemainder && !invalid && (
              <div className="alert warning">The recording stops here. The rest of the hand was not recorded.</div>
            )}
            {invalid && atEnd && (
              <div className="alert error">Replay stops before action {invalid.index + 1}: {rep.actions[invalid.index].message}</div>
            )}
          </section>
          <section className="panel">
            <h2>Hand history</h2>
            <ol className="frame-list">
              {frames.slice(0, index + 1).map((f, i) => (
                <li key={i} className={`${i === index ? 'current' : ''} kind-${f.kind} ${i === decisionFrame ? 'is-decision' : ''}`}>
                  <button type="button" onClick={() => setIndex(i)}>
                    {i === decisionFrame && '◆ '}
                    {f.label}
                    <span className="muted"> · pot {formatBB(f.potTotal, settings.blinds.bb)}</span>
                  </button>
                </li>
              ))}
              {atEnd && rep.unrecordedRemainder && <li className="unrecorded">… later play not recorded</li>}
            </ol>
          </section>
          {atEnd && hand.notes && (
            <section className="panel"><h2>Notes</h2><p className="notes">{hand.notes}</p></section>
          )}
        </div>
      </div>
    </div>
  );
}
