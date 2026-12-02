import { useEffect, useState, type FormEvent } from 'react';
import { randomSeed } from '../engine/drill.ts';
import { formatDollars, parseDollars } from '../engine/money.ts';
import {
  advanceRegistration, newTournamentRegistration, registerTournamentHero, registrationProblem, registrationSnapshot,
  type RegistrationConfig, type RegistrationPhase, type TournamentRegistration,
} from '../engine/tournamentRegistration.ts';

const DEFAULTS: RegistrationConfig = { openingEntries: 21, lateEntries: 9, lateLevels: 4, buyIn: 200, fee: 20 };
const SESSION_KEY = 'poker-tournament-registration-preview-v1';
const PHASE_LABELS: Record<RegistrationPhase, string> = { regular: 'Regular registration', late: 'Late registration', closed: 'Registration closed' };

function initialRegistration(): TournamentRegistration {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as TournamentRegistration | null;
    if (saved?.config && !registrationProblem(saved.config) && Number.isInteger(saved.period) && saved.period >= 0 &&
      Array.isArray(saved.openingArrivals) && Array.isArray(saved.lateArrivals)) return saved;
  } catch { /* The preview can still run with browser storage disabled. */ }
  return newTournamentRegistration(DEFAULTS, randomSeed());
}

function toDraft(config: RegistrationConfig) {
  return {
    openingEntries: String(config.openingEntries), lateEntries: String(config.lateEntries), lateLevels: String(config.lateLevels),
    buyIn: formatDollars(config.buyIn).slice(1), fee: formatDollars(config.fee).slice(1),
  };
}

const count = (text: string) => /^\d+$/.test(text.trim()) ? Number(text) : NaN;
function cents(text: string) {
  const value = parseDollars(text);
  return value.ok ? value.units : NaN;
}

export function TournamentRegistrationPage() {
  const [state, setState] = useState(initialRegistration);
  const [draft, setDraft] = useState(() => toDraft(state.config));
  const [error, setError] = useState('');
  const snapshot = registrationSnapshot(state);
  const closed = snapshot.phase === 'closed';

  useEffect(() => {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(state)); } catch { /* The preview still works this visit. */ }
  }, [state]);

  function reset(event: FormEvent) {
    event.preventDefault();
    const config = {
      openingEntries: count(draft.openingEntries), lateEntries: count(draft.lateEntries), lateLevels: count(draft.lateLevels),
      buyIn: cents(draft.buyIn), fee: cents(draft.fee),
    };
    const problem = registrationProblem(config);
    setError(problem ?? '');
    if (!problem) setState(newTournamentRegistration(config, randomSeed()));
  }

  return <>
    <div className="toolbar"><a href="#/play/tournaments">← Tournaments</a><h1>MTT registration preview</h1></div>
    <section className="panel">
      <div className="toolbar"><h2>{PHASE_LABELS[snapshot.phase]}</h2><span className="muted">{snapshot.level === null
        ? `Round ${state.period + 1} of ${state.openingArrivals.length}` : `Level ${snapshot.level}`}</span></div>
      <div className="facts" aria-live="polite">
        <div className="fact"><span className="fact-label">Total entries</span><strong>{snapshot.entries.toLocaleString()}</strong></div>
        <div className="fact"><span className="fact-label">Regular entries</span><strong>{snapshot.regular.toLocaleString()}</strong></div>
        <div className="fact"><span className="fact-label">Late entries</span><strong>{snapshot.late.toLocaleString()}</strong></div>
        <div className="fact"><span className="fact-label">{closed ? 'Final prize pool' : 'Current prize pool'}</span><strong>{formatDollars(snapshot.prizePool)}</strong></div>
        <div className="fact"><span className="fact-label">Per entry to prize pool</span><strong>{formatDollars(state.config.buyIn - state.config.fee)}</strong></div>
      </div>
      <p>{closed ? 'Entries are closed and the prize pool is locked.' : state.config.lateLevels === 0
        ? 'Registration closes when the event starts.' : `Registration closes after level ${state.config.lateLevels}.`}</p>
      <div className="row wrap">
        <button type="button" disabled={closed || !!state.heroEntry} onClick={() => setState(registerTournamentHero)}>
          {state.heroEntry ? 'Registered' : 'Register your entry'}
        </button>
        {state.heroEntry && <span className="muted">{state.heroEntry.level === null ? 'Registered before the start' : `Registered on level ${state.heroEntry.level}`}</span>}
        {!closed && <button type="button" className="primary" onClick={() => setState(advanceRegistration)}>
          {snapshot.phase === 'regular' ? 'Simulate opening entries' : `Simulate level ${snapshot.level} entries`}
        </button>}
      </div>
    </section>
    <form className="panel" onSubmit={reset}>
      <h2>Registration setup</h2>
      <div className="form-grid">
        <label>Opening opponents<input inputMode="numeric" value={draft.openingEntries} onChange={(event) => setDraft({ ...draft, openingEntries: event.target.value })} /></label>
        <label>Late opponents<input inputMode="numeric" value={draft.lateEntries} onChange={(event) => setDraft({ ...draft, lateEntries: event.target.value })} /></label>
        <label>Last late-registration level<input inputMode="numeric" value={draft.lateLevels} onChange={(event) => setDraft({ ...draft, lateLevels: event.target.value })} /></label>
        <label>Buy-in ($)<input inputMode="decimal" value={draft.buyIn} onChange={(event) => setDraft({ ...draft, buyIn: event.target.value })} /></label>
        <label>Fee included in buy-in ($)<input inputMode="decimal" value={draft.fee} onChange={(event) => setDraft({ ...draft, fee: event.target.value })} /></label>
      </div>
      <button type="submit">Start new preview</button>
      {error && <p role="alert" className="field-error">{error}</p>}
    </form>
  </>;
}
