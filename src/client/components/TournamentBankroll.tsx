import { useEffect, useState, type FormEvent } from 'react';
import { formatDollars, parseDollars } from '../../engine/money.ts';
import { isTournamentBankrollSettings, tournamentBankroll, type TournamentBankrollSettings } from '../../engine/tournamentBankroll.ts';
import type { TournamentSummary } from '../../engine/tournament.ts';
import { api } from '../api.ts';

const percentage = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

function money(cents: bigint) {
  const positive = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}$${(positive / 100n).toLocaleString()}.${String(positive % 100n).padStart(2, '0')}`;
}

export function TournamentBankroll({ entries, buyIn }: { entries: TournamentSummary[]; buyIn: number }) {
  const [settings, setSettings] = useState<TournamentBankrollSettings | null>(null);
  const [opening, setOpening] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  useEffect(() => {
    let active = true;
    api.getTournamentBankroll().then((saved) => {
      if (!active) return;
      setSettings(saved);
      setOpening(saved.opening === null ? '' : formatDollars(saved.opening).slice(1));
      setTarget(saved.targetBuyIns === null ? '' : String(saved.targetBuyIns));
    }).catch((problem: Error) => { if (active) setError(problem.message); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    const parsed = parseDollars(opening);
    const next = {
      opening: opening.trim() === '' ? null : parsed.ok ? parsed.units : NaN,
      targetBuyIns: target.trim() === '' ? null : /^\d+$/.test(target.trim()) ? Number(target) : NaN,
    };
    setStatus('');
    if (!isTournamentBankrollSettings(next)) { setError('Enter a valid opening balance and a whole, positive buy-in target.'); return; }
    setBusy(true);
    setError('');
    try { setSettings(await api.saveTournamentBankroll(next)); setStatus('Bankroll settings saved.'); }
    catch (problem) { setError(problem instanceof Error ? problem.message : String(problem)); }
    finally { setBusy(false); }
  }

  const totals = settings ? tournamentBankroll(entries, settings) : null;
  const entryPrice = Number.isSafeInteger(buyIn) && buyIn > 0 ? BigInt(buyIn) : null;
  const balance = totals?.balance ?? null;
  const available = balance === null ? null : balance < 0n ? 0n : balance;
  const entriesCovered = available !== null && entryPrice !== null ? available / entryPrice : null;
  const targetBuyIns = settings?.targetBuyIns ?? null;
  const targetPrice = available !== null && targetBuyIns !== null ? available / BigInt(targetBuyIns) : null;

  const short = targetBuyIns !== null && entriesCovered !== null && entriesCovered < BigInt(targetBuyIns);
  return <section className="panel" aria-label="Simulated tournament bankroll">
    {totals && <div className="status-strip">
      <span><span className="strip-label">Bankroll</span><strong>{balance === null ? 'Not set' : money(balance)}</strong></span>
      <span><span className="strip-label">ROI</span><strong>{totals.roi === null ? '—' : percentage.format(totals.roi)}</strong></span>
      <span><span className="strip-label">Profit</span><strong>{money(totals.profit)}</strong></span>
      <span><span className="strip-label">Cashed</span><strong>{totals.cashed} of {totals.finished}{totals.finished ? ` · ${percentage.format(totals.cashed / totals.finished)}` : ''}</strong></span>
      {entriesCovered !== null && <span className={short ? 'status-partial' : 'muted'}>
        Covers {entriesCovered.toLocaleString()} {entriesCovered === 1n ? 'entry' : 'entries'} at {money(entryPrice!)}
      </span>}
    </div>}
    <details className="compact-details" open={settings !== null && settings.opening === null}>
      <summary>Bankroll details and settings</summary>
      {totals && <div className="facts">
        <div className="fact"><span className="fact-label">Prizes</span><strong>{money(totals.prizes)}</strong></div>
        <div className="fact"><span className="fact-label">Buy-ins paid</span><strong>{money(totals.spent)}</strong></div>
        <div className="fact"><span className="fact-label">Active entries</span><strong>{totals.active} · {money(totals.activeBuyIns)}</strong></div>
      </div>}
      {targetBuyIns !== null && targetPrice !== null && <p className={short ? 'status-partial' : 'muted'}>
        Your {targetBuyIns.toLocaleString()}-buy-in target supports a maximum entry of {money(targetPrice)}.
      </p>}
      <p className="small muted">The opening balance applies to all saved tournaments. ROI and profit use finished events’ buy-ins and prizes.</p>
      {settings && <form onSubmit={save} aria-busy={busy}>
        <div className="form-grid">
          <label>Opening bankroll ($)<input inputMode="decimal" value={opening} onChange={(event) => setOpening(event.target.value)} disabled={busy} /></label>
          <label>Target buy-ins<input inputMode="numeric" value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy} /></label>
        </div>
        <button type="submit" disabled={busy}>Save bankroll settings</button> {status && <span role="status" className="muted">{status}</span>}
      </form>}
    </details>
    {error && <p role="alert" className="field-error">{error}</p>}
  </section>;
}
