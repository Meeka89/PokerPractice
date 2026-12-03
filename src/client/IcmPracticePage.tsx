import { useEffect, useRef, useState } from 'react';
import {
  FINAL_TABLE_PRACTICE, ICM_POSITIONS, SMALL_BLIND_PRACTICE, randomIcmSpot, reviewIcmSpot,
  type IcmAttempt, type IcmChoice, type IcmMode, type IcmPracticeInput, type IcmReview,
} from '../engine/icmPractice.ts';
import { cardLabel, parseCard } from '../engine/cards.ts';
import { randomSeed } from '../engine/drill.ts';
import { bbNumber, formatBB, formatDollars, parseBigBlinds, parseDollars } from '../engine/money.ts';
import { UNITS_PER_BB, type AnteType } from '../engine/types.ts';
import { api } from './api.ts';
import { AnimationSpeedControl, DealPreview } from './components/TableMotion.tsx';

const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
const RECENT_ATTEMPTS = 8;
const moneyText = (cents: number) => (cents / 100).toFixed(2);
const percent = (fraction: number) => (fraction * 100).toFixed(1) + '%';

function toForm(input: IcmPracticeInput) {
  return {
    mode: input.mode ?? 'call',
    stacks: input.stacks.map((stack) => stack === null ? '' : bbNumber(stack)),
    sb: bbNumber(input.blinds.sb),
    ante: bbNumber(input.blinds.ante),
    anteType: input.blinds.anteType,
    hero: input.hero.map((card) => card ?? ''),
    range: input.range,
    payouts: input.payouts.map((payout) => payout === null ? '' : moneyText(payout)),
    dealSeed: input.dealSeed,
  };
}

function toAmount(text: string, parse = parseBigBlinds) {
  const result = parse(text);
  return result.ok && Number.isSafeInteger(result.units) ? result.units : null;
}

function signed(value: number, format: (value: number) => string) {
  return value > 0 ? `+${format(value)}` : format(value);
}

function verdict({ difference, margin }: IcmReview['chip'], action: string, format: (value: number) => string) {
  if (Math.abs(difference) <= Math.max(0.5, margin)) return 'Too close to call';
  return `${difference > 0 ? action : 'Fold'} by ${format(Math.abs(difference))}`;
}

function IcmComparison({ review, choice }: { review: IcmReview; choice: IcmChoice }) {
  const { chip, prize, outcomes, payoutIssue } = review;
  const shove = review.mode === 'shove';
  const action = shove ? 'Shove' : 'Call';
  const heroIndex = ICM_POSITIONS.indexOf(shove ? 'SB' : 'BB');
  const opponentIndex = ICM_POSITIONS.indexOf(shove ? 'BB' : 'BTN');
  const opponent = shove ? 'Big blind' : 'Button';
  const bb = (units: number) => formatBB(Math.round(units));
  const dollars = (cents: number) => formatDollars(Math.round(cents));
  const comparisons = [{ label: 'Chip EV', value: chip, format: bb }];
  if (prize) comparisons.push({ label: 'Payout EV (ICM)', value: prize, format: dollars });
  return (
    <section className="panel" aria-label="Decision review">
      <h2>You chose {choice}</h2>
      {shove && <p>Big blind folds <strong>{percent(review.foldFrequency)}</strong> and calls <strong>{percent(1 - review.foldFrequency)}</strong>.</p>}
      <table className="library">
        <thead><tr>
          <th scope="col">Comparison</th><th scope="col">Fold</th><th scope="col">{action}</th><th scope="col">{action} minus fold</th>
          {shove && <><th scope="col">From BB folds</th><th scope="col">From BB calls</th></>}
          <th scope="col">Higher estimated EV</th>
        </tr></thead>
        <tbody>
          {comparisons.map(({ label, value, format }) => (
            <tr key={label}>
              <th scope="row">{label}</th><td>{format(value.fold)}</td>
              <td>{format('shove' in value ? value.shove : value.call)}</td><td>{signed(value.difference, format)}</td>
              {'shove' in value && <><td>{signed(value.foldContribution, format)}</td><td>{signed(value.callContribution, format)}</td></>}
              <td>{verdict(value, action, format)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {payoutIssue && <p className="field-error" role="status">Payout EV pending. {payoutIssue}</p>}
      <p className="muted">Chip EV is the expected change from your starting stack. Payout EV is the expected prize money. “Too close to call” means the estimated difference is within sampling error or display precision.</p>
      {shove && <p className="muted">The two big-blind responses contribute to the shove advantage in proportion to how often each happens.</p>}
      <table className="library">
        <caption className="muted">Stacks and prize equity after each outcome</caption>
        <thead><tr><th scope="col">Outcome</th><th scope="col">Chance if you {action.toLowerCase()}</th><th scope="col">Your stack</th><th scope="col">{opponent} stack</th><th scope="col">Your prize equity</th></tr></thead>
        <tbody>
          {outcomes.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              <td>{row.chance === null ? '—' : percent(row.chance)}</td>
              <td>{formatBB(row.stacks[heroIndex])}</td>
              <td>{formatBB(row.stacks[opponentIndex])}</td>
              <td>{row.payout === null ? '—' : dollars(row.payout)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function IcmPracticePage() {
  const [form, setForm] = useState(() => toForm(FINAL_TABLE_PRACTICE));
  const [choice, setChoice] = useState<IcmChoice | null>(null);
  const [showAllAttempts, setShowAllAttempts] = useState(false);
  const [restored, setRestored] = useState<IcmAttempt | null>(null);
  const [attempts, setAttempts] = useState<IcmAttempt[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ id: string; payload: string } | null>(null);

  useEffect(() => {
    let active = true;
    api.listIcmAttempts().then((rows) => {
      if (active) setAttempts((current) => [...current, ...rows.filter((row) => !current.some((item) => item.id === row.id))]);
    }).catch((error: Error) => { if (active) setHistoryError(error.message); });
    return () => { active = false; };
  }, []);

  const edit = (changes: Partial<typeof form>) => {
    const dealChanged = changes.stacks || changes.hero || changes.sb !== undefined || changes.ante !== undefined || changes.anteType !== undefined;
    setForm({ ...form, ...changes, dealSeed: dealChanged ? undefined : form.dealSeed });
    setRestored(null);
    setSaveStatus(choice ? 'Comparison updated. Choose an action to save this setup.' : '');
  };
  const sb = toAmount(form.sb);
  const ante = form.anteType === 'none' ? 0 : toAmount(form.ante);
  const shove = form.mode === 'shove';
  const aggressiveAction = shove ? 'Shove' : 'Call';
  const heroPosition = shove ? 'SB' : 'BB';
  const example = shove ? SMALL_BLIND_PRACTICE : FINAL_TABLE_PRACTICE;
  const input: IcmPracticeInput = {
    mode: shove ? 'shove' : undefined,
    stacks: form.stacks.map((stack) => toAmount(stack)),
    blinds: { sb: sb ?? 0, bb: UNITS_PER_BB, ante: ante ?? 0, anteType: form.anteType },
    hero: form.hero.map(parseCard),
    range: form.range,
    payouts: form.payouts.map((payout) => toAmount(payout, parseDollars)),
    dealSeed: form.dealSeed,
  };
  const result = sb === null || ante === null
    ? { review: null, error: 'Enter a valid small blind and ante in BB.' }
    : reviewIcmSpot(input);
  const review = restored?.review ?? result.review;
  const pool = input.payouts.every((payout) => payout !== null) ? input.payouts.reduce((sum, payout) => sum + payout, 0) : 0;
  const paidCount = input.payouts.filter((payout) => payout !== null && payout > 0).length;
  const paidSummary = pool > 0 && Number.isSafeInteger(pool) ? `${paidCount} ${paidCount === 1 ? 'place' : 'places'} paid from ${formatDollars(pool)}` : 'enter the prizes';

  function selectSpot(mode: IcmMode) {
    const spot = toForm(mode === 'shove' ? SMALL_BLIND_PRACTICE : FINAL_TABLE_PRACTICE);
    setForm({ ...form, mode, stacks: spot.stacks, hero: spot.hero, range: spot.range, dealSeed: undefined });
    setChoice(null);
    setRestored(null);
    setSaveStatus('');
  }

  function dealNewSpot() {
    const deal = sb !== null && ante !== null ? randomIcmSpot(input.blinds, randomSeed(), form.mode) : null;
    if (!deal) {
      setSaveStatus('Check the small blind and ante before dealing a new spot.');
      return;
    }
    setForm({ ...form, stacks: deal.stacks.map((stack) => bbNumber(stack)), hero: deal.hero, dealSeed: deal.dealSeed });
    setChoice(null);
    setRestored(null);
    setSaveStatus('New stacks and cards dealt.');
  }

  async function answer(action: IcmChoice) {
    if (!result.review || busy) return;
    setChoice(action);
    setRestored(null);
    setBusy(true);
    setSaveStatus('Saving decision…');
    const payload = JSON.stringify({ action, input });
    if (pending.current?.payload !== payload) pending.current = { id: crypto.randomUUID(), payload };
    try {
      const attempt = await api.recordIcmAttempt(pending.current.id, action, input);
      pending.current = null;
      setAttempts((rows) => [attempt, ...rows.filter((row) => row.id !== attempt.id)].slice(0, 50));
      setRestored(attempt);
      setSaveStatus('Decision saved.');
    } catch (error) {
      setSaveStatus(`Could not save the decision. ${error instanceof Error ? error.message : 'Try again.'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="toolbar"><h1>Final-table ICM practice</h1></div>
      <div className="toolbar">
        <label className="inline">Decision spot
          <select value={form.mode} disabled={busy} onChange={(e) => selectSpot(e.target.value as IcmMode)}>
            <option value="call">BB vs button shove</option>
            <option value="shove">SB shove or fold</option>
          </select>
        </label>
        <span className="spacer" />
        <AnimationSpeedControl />
      </div>
      <p>{shove
        ? 'Seven players remain. Everyone folds to you in the small blind, with only the big blind left to act.'
        : 'Seven players remain. UTG through CO fold, the button shoves, and the small blind folds. You close the action in the big blind.'}</p>
      <section className="panel">
        <h2>Your decision</h2>
        {review && (
          <div className="facts">
            <div className="fact"><span className="fact-label">Your hand</span><DealPreview cards={input.hero} deal={input.dealSeed ?? form.mode} /></div>
            {review.mode === 'shove'
              ? <div className="fact"><span className="fact-label">Shove to</span>{formatBB(review.raiseTo)}</div>
              : <div className="fact"><span className="fact-label">To call</span>{formatBB(review.price)}</div>}
            <div className="fact"><span className="fact-label">Pot if called</span>{formatBB(review.pot)}</div>
          </div>
        )}
        {result.error && <p role="status" className="field-error">{result.error}</p>}
        <div className="toolbar">
          <button type="button" className="primary" disabled={busy || !result.review} onClick={() => void answer(form.mode)}>{aggressiveAction}</button>
          <button type="button" disabled={busy || !result.review} onClick={() => void answer('fold')}>Fold</button>
          <button type="button" disabled={busy} onClick={dealNewSpot}>New spot</button>
          {choice && <button type="button" disabled={busy} onClick={() => { setChoice(null); setRestored(null); setSaveStatus(''); }}>Hide review</button>}
          <span role="status" className="muted">{saveStatus}</span>
        </div>
      </section>
      {choice && review && <IcmComparison review={review} choice={choice} />}
      <details className="panel">
        <summary>Spot setup <span className="muted">· stacks, blinds, your cards and the {shove ? 'calling' : 'shove'} range</span></summary>
        <h3 className="small">Starting stacks (BB)</h3>
        <div className="form-grid">
          {ICM_POSITIONS.map((pos, index) => (
            <label key={pos}>{pos === heroPosition ? pos + ' (you)' : pos}
              <input inputMode="decimal" maxLength={18} value={form.stacks[index]} disabled={busy}
                onChange={(e) => edit({ stacks: form.stacks.map((value, i) => i === index ? e.target.value : value) })} />
            </label>
          ))}
        </div>
        <div className="form-grid">
          <label>Small blind (BB)<input inputMode="decimal" maxLength={18} value={form.sb} disabled={busy} onChange={(e) => edit({ sb: e.target.value })} /></label>
          <label>Ante type<select value={form.anteType} disabled={busy} onChange={(e) => edit({ anteType: e.target.value as AnteType })}>
            <option value="bb">Big-blind ante</option><option value="each">Per player</option><option value="none">None</option>
          </select></label>
          {form.anteType !== 'none' && <label>Ante (BB)<input inputMode="decimal" maxLength={18} value={form.ante} disabled={busy} onChange={(e) => edit({ ante: e.target.value })} /></label>}
          {form.hero.map((card, i) => (
            <label key={i}>Hero card {i + 1}<input value={card} maxLength={3} placeholder={example.hero[i] ?? ''} disabled={busy}
              onChange={(e) => edit({ hero: form.hero.map((value, index) => index === i ? e.target.value : value) })} /></label>
          ))}
        </div>
        <label className="stacked">{shove ? 'Big blind calling range' : 'Button shove range'}
          <input value={form.range} maxLength={2000} disabled={busy} onChange={(e) => edit({ range: e.target.value })} aria-describedby="icm-range-help" />
        </label>
        <small id="icm-range-help" className="muted">
          Try <code>66+, A9s+, ATo+, KQs:50</code>. A weight of 50 uses that hand half the time.
          {shove && <> Use <code>none</code> for always fold or <code>all</code> for always call.</>}
        </small>
      </details>
      <details className="panel">
        <summary>Payouts <span className="muted">· {paidSummary}</span></summary>
        <div className="row wrap">
          <button type="button" disabled={busy} onClick={() => edit({ payouts: toForm(FINAL_TABLE_PRACTICE).payouts })}>Example payouts</button>
          <button type="button" disabled={busy || pool <= 0 || !Number.isSafeInteger(pool)}
            onClick={() => edit({ payouts: [moneyText(pool), ...PLACES.slice(1).map(() => '0')] })}>Winner takes all</button>
        </div>
        <div className="form-grid">
          {PLACES.map((place, index) => (
            <label key={place}>{place} place<input inputMode="decimal" maxLength={18} value={form.payouts[index]} disabled={busy}
              onChange={(e) => edit({ payouts: form.payouts.map((value, i) => i === index ? e.target.value : value) })} /></label>
          ))}
        </div>
      </details>
      <p className="muted small">ICM estimates payout equity from current stacks and prizes. Showdown odds use {review?.reference.trials.toLocaleString() ?? '200,000'} simulated deals with your cards and the entered {shove ? 'calling' : 'shove'} frequencies. Folded cards are unknown. The example range and prizes are editable assumptions.</p>
      {(attempts.length > 0 || historyError) && (
        <section className="panel">
          <h2>Recent decisions</h2>
          {historyError && <p className="field-error">Could not load saved decisions. {historyError}</p>}
          <table className="library">
            <thead><tr><th scope="col">Saved</th><th scope="col">Spot</th><th scope="col">Hero hand</th><th scope="col">Choice</th><th scope="col">Payout EV</th><th scope="col">Review</th></tr></thead>
            <tbody>
              {(showAllAttempts ? attempts : attempts.slice(0, RECENT_ATTEMPTS)).map((attempt) => <tr key={attempt.id}>
                <td>{new Date(attempt.savedAt).toLocaleString()}</td><td>{attempt.input.mode === 'shove' ? 'SB shove or fold' : 'BB vs button shove'}</td>
                <td>{attempt.input.hero.map(cardLabel).join(' ')}</td><td>{attempt.choice}</td>
                <td>{attempt.review.prize ? verdict(attempt.review.prize, attempt.input.mode === 'shove' ? 'Shove' : 'Call', (cents) => formatDollars(Math.round(cents))) : 'Pending'}</td>
                <td><button type="button" disabled={busy} onClick={() => {
                  setForm(toForm(attempt.input));
                  setChoice(attempt.choice);
                  setRestored(attempt);
                  setSaveStatus('Showing saved decision.');
                }}>Open decision</button></td>
              </tr>)}
            </tbody>
          </table>
          {attempts.length > RECENT_ATTEMPTS && <button type="button" className="link-button" onClick={() => setShowAllAttempts(!showAllAttempts)}>
            {showAllAttempts ? 'Show recent only' : `Show all ${attempts.length}`}
          </button>}
        </section>
      )}
    </>
  );
}
