import { useEffect, useRef, useState } from 'react';
import { bbNumber, formatBB, parseBigBlinds } from '../../engine/money.ts';
import { checkAction, replayHand, type LegalOptions, type Replay } from '../../engine/replay.ts';
import type { HandAction, HandRecord, Units } from '../../engine/types.ts';
import { decisionFacts } from '../format.ts';

export function HeroActions({ hand, replay, legal, onAct, busy = false, seatNumber }: {
  hand: HandRecord; replay: Replay; legal: LegalOptions;
  onAct: (action: HandAction) => string | null | Promise<string | null>;
  busy?: boolean;
  /** Converts the hand's seat to the seat shown at the table. */
  seatNumber?: (seat: number) => number;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const frame = replay.frames.at(-1)!;
  const seat = hand.heroSeat;
  const bb = hand.settings.blinds.bb;
  const chips = hand.settings.game.type === 'tournament' && hand.settings.game.chipAmounts;
  const unit = chips ? 'chips' : 'BB';
  const fmt = (amount: Units) => formatBB(amount, bb);
  useEffect(() => {
    setText('');
    setError(null);
  }, [hand.id, hand.actions.length]);

  const send = async (a: HandAction) => {
    if (busy) return;
    const problem = await onAct(a);
    if (problem) setError(problem);
  };
  const wholeChips = /^\d+$/.test(text.trim()) && Number.isSafeInteger(Number(text));
  const parsed = !text.trim() ? null : chips
    ? wholeChips ? { ok: true as const, units: Number(text) } : { ok: false as const, error: 'Enter a whole-chip amount.' }
    : parseBigBlinds(text, bb);
  const confirmRaise = () => {
    if (!parsed) return setError('Enter an amount first');
    if (!parsed.ok) return setError(parsed.error);
    const action: HandAction = { seat, type: legal.aggressive, to: parsed.units };
    const problem = checkAction(replayHand(hand).final!, legal, action, fmt);
    if (problem) return setError(problem);
    send(action);
  };
  const fill = (u: Units) => {
    setText(chips ? String(u) : bbNumber(u, bb));
    setError(null);
    inputRef.current?.focus();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (busy || t.tagName === 'INPUT' || t.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f' && legal.canFold) send({ seat, type: 'fold' });
      else if (k === 'x' && legal.canCheck) send({ seat, type: 'check' });
      else if (k === 'c' && legal.canCall) send({ seat, type: 'call' });
      else if ((k === 'r' || k === 'b') && legal.canAggress) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const potAfterCall = frame.potTotal + legal.toCall;
  const quick: { label: string; to: Units }[] = [];
  if (legal.canAggress && legal.minTo !== null) {
    quick.push({ label: 'Min', to: legal.minTo });
    if (frame.state.phase === 'preflop') (legal.facing <= bb ? [2.5, 3] : [3]).forEach((m) => quick.push({ label: `${m}×`, to: Math.round(legal.facing * m) }));
    else [0.33, 0.5, 0.75, 1].forEach((p) => quick.push({ label: p === 1 ? 'Pot' : `${Math.round(p * 100)}%`, to: legal.facing + Math.round(potAfterCall * p) }));
    if (legal.maxTo !== null) quick.push({ label: 'All-in', to: legal.maxTo });
  }
  const valid = quick.filter((q) => q.to >= (legal.minTo ?? 0) && (legal.maxTo === null || q.to <= legal.maxTo));

  return (
    <section className="panel" aria-busy={busy}>
      <h2>Your move <span className="muted">· {replay.positions[seat]}</span></h2>
      <div className="facts">
        {decisionFacts(frame.state, legal, hand.settings, frame.potTotal, seatNumber).map((f) => (
          <div key={f.label} className="fact"><span className="fact-label">{f.label}</span><span className="fact-value">{f.value}</span></div>
        ))}
      </div>
      <div className="action-buttons">
        {legal.canFold && <button type="button" className="act fold" disabled={busy} onClick={() => void send({ seat, type: 'fold' })}><kbd>F</kbd> Fold</button>}
        {legal.canCheck && <button type="button" className="act check" disabled={busy} onClick={() => void send({ seat, type: 'check' })}><kbd>X</kbd> Check</button>}
        {legal.canCall && <button type="button" className="act call" disabled={busy} onClick={() => void send({ seat, type: 'call' })}><kbd>C</kbd> Call {fmt(legal.toCall)}{legal.callIsAllIn ? ' all-in' : ''}</button>}
      </div>
      {legal.canAggress && (
        <div className="aggress">
          <label className="aggress-label"><kbd>{legal.aggressive === 'bet' ? 'B' : 'R'}</kbd> {legal.aggressive === 'bet' ? 'Bet' : 'Raise to'}
            <input ref={inputRef} aria-label={`${legal.aggressive === 'bet' ? 'Bet' : 'Raise to'} amount in ${unit}`} value={text} style={{ width: 80 }} disabled={busy}
              onChange={(e) => { setText(e.target.value); setError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmRaise(); if (e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
          </label>
          <span className="unit">{unit}</span>
          {valid.map((q) => <button key={q.label} type="button" className="quick" disabled={busy} onClick={() => fill(q.to)}>{q.label}</button>)}
          <button type="button" className="act raise" disabled={busy || !parsed?.ok} onClick={confirmRaise}>
            Confirm {legal.aggressive} {parsed?.ok ? `to ${fmt(parsed.units)}` : ''}
          </button>
          <div className="muted small">Min {legal.aggressive} to {fmt(legal.minTo ?? 0)}{legal.maxTo !== null ? ` · all-in is ${fmt(legal.maxTo)}` : ''}</div>
        </div>
      )}
      {error && <div className="field-error" role="alert">{error}</div>}
    </section>
  );
}
