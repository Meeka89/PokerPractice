import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { SCENARIOS, isAllIn, isLimpLine, matchChart, referenceTableSizes, scenarioLabel, spotLabel, uncoveredReason, validateSpot, type ChartRevision, type ChartSpot, type Scenario, type SpotQuery } from '../engine/charts.ts';
import { PREFLOP_STUDY_SOURCES } from '../engine/lowStakesCharts.ts';
import { HEADS_UP_STUDY_SOURCES } from '../engine/headsUpCharts.ts';
import { HEADS_UP_TOURNAMENT_SOURCES } from '../engine/headsUpTournamentCharts.ts';
import { SEVEN_MAX_STUDY_SOURCES } from '../engine/sevenMaxTournamentCharts.ts';
import { formatBB, parseBigBlinds } from '../engine/money.ts';
import { preflopOrder } from '../engine/positions.ts';
import { UNITS_PER_BB } from '../engine/types.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';

export function encodeSpot(spot: ChartSpot): string {
  return encodeURIComponent(JSON.stringify(spot));
}

function ProvenanceBadge({ kind }: { kind: string }) {
  return kind === 'starter'
    ? <span className="badge badge-starter">Starter</span>
    : <span className="badge">Custom</span>;
}
export { ProvenanceBadge };

export type ChartGroup = {
  key: string;
  gameType: ChartSpot['gameType'];
  tableSize: number;
  depth: number;
  charts: ChartRevision[];
};

export function chartGroupKey({ gameType, tableSize, depth }: ChartSpot) {
  return `${gameType}|${tableSize}|${depth}`;
}

export function groupLabel({ gameType, tableSize, depth }: ChartGroup) {
  return `${gameType === 'cash' ? 'Cash' : 'Tournament'} ${tableSize}-max, ${formatBB(depth)}`;
}

export function groupCharts(charts: ChartRevision[]): ChartGroup[] {
  const groups = new Map<string, ChartGroup>();
  for (const r of charts) {
    const { gameType, tableSize, depth } = r.chart.spot;
    const key = chartGroupKey(r.chart.spot);
    const group = groups.get(key) ?? { key, gameType, tableSize, depth, charts: [] };
    group.charts.push(r);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.gameType.localeCompare(b.gameType) || a.tableSize - b.tableSize || a.depth - b.depth);
}

const LOOKUP_DEFAULT = { gameType: 'cash' as ChartSpot['gameType'], tableSize: 6, heroPosition: 'BTN', scenario: 'vs-open' as Scenario,
  villainPosition: 'CO', depth: '100', openTo: '2.5', threeBetTo: '' };
const BROWSE_KEY = 'poker-practice.chart-browser';
type ChartBrowserState = { lookup: typeof LOOKUP_DEFAULT; coverage: string | null };

export function useChartBrowserState() {
  const [state, setState] = useState<ChartBrowserState>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(BROWSE_KEY) ?? 'null') as Partial<ChartBrowserState> | null;
      const lookup = saved?.lookup;
      const validLookup = lookup && (lookup.gameType === 'cash' || lookup.gameType === 'tournament') && SCENARIOS.includes(lookup.scenario) &&
        Number.isInteger(lookup.tableSize) && lookup.tableSize >= 2 && lookup.tableSize <= 10 &&
        [lookup.heroPosition, lookup.villainPosition, lookup.depth, lookup.openTo, lookup.threeBetTo].every((value) => typeof value === 'string');
      return { lookup: validLookup ? lookup : LOOKUP_DEFAULT, coverage: typeof saved?.coverage === 'string' ? saved.coverage : null };
    } catch {
      return { lookup: LOOKUP_DEFAULT, coverage: null };
    }
  });
  useEffect(() => {
    try { sessionStorage.setItem(BROWSE_KEY, JSON.stringify(state)); } catch { /* Keep the selection in memory if storage is unavailable. */ }
  }, [state]);
  return [state, setState] as const;
}

/** Look up a spot and browse charts and coverage by game, table size and stack. */
export function ChartsPage({ browser, setBrowser }: { browser: ChartBrowserState; setBrowser: Dispatch<SetStateAction<ChartBrowserState>> }) {
  const [charts, setCharts] = useState<ChartRevision[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { lookup: q, coverage } = browser;

  useEffect(() => {
    api.listCharts().then(setCharts, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const order = preflopOrder(q.tableSize);
  const all = useMemo(() => (charts ?? []).map((r) => r.chart), [charts]);
  const parse = (t: string) => {
    const r = parseBigBlinds(t);
    return r.ok ? r.units : null;
  };
  const query: SpotQuery = {
    gameType: q.gameType, tableSize: q.tableSize, heroPosition: q.heroPosition, scenario: q.scenario,
    villainPosition: q.scenario === 'open' ? null : q.villainPosition,
    depth: parse(q.depth),
    openTo: q.scenario === 'vs-open' || q.scenario === 'vs-3bet' ? parse(q.openTo) : null,
    threeBetTo: q.scenario === 'vs-3bet' || q.scenario === 'vs-iso' ? parse(q.threeBetTo) : null,
  };
  const sizeFaced = query.threeBetTo ?? query.openTo;
  if (sizeFaced !== null && query.depth !== null) {
    const ante = query.gameType === 'tournament' && query.villainPosition === 'BB' ? UNITS_PER_BB : 0;
    query.allInFaced = sizeFaced === query.depth - ante;
  }
  const match = charts ? matchChart(all, query) : null;
  const facesOpening = q.scenario === 'vs-open' || q.scenario === 'vs-limp';
  const villains = order.filter((p) => p !== q.heroPosition && (facesOpening ? order.indexOf(p) < order.indexOf(q.heroPosition) : order.indexOf(p) > order.indexOf(q.heroPosition)));
  const set = (patch: Partial<typeof q>) => setBrowser((prev) => ({ ...prev, lookup: { ...prev.lookup, ...patch } }));
  const newSpot: ChartSpot | null = query.depth === null ? null : { ...query, depth: query.depth };
  const tableSizes = referenceTableSizes(query.gameType, query.tableSize);
  const otherSizes = match ? [] : all.filter(({ spot }) => spot.gameType === query.gameType && tableSizes.includes(spot.tableSize) &&
    spot.heroPosition === query.heroPosition && spot.scenario === query.scenario && spot.villainPosition === query.villainPosition);

  const grouped = useMemo(() => groupCharts(charts ?? []), [charts]);
  const active = grouped.find(({ key }) => key === coverage) ?? grouped[0];

  return (
    <div>
      <div className="toolbar">
        <h1>Reference charts</h1>
        <span className="spacer" />
        <a href="#/charts/postflop">Postflop charts</a>
        <button type="button" onClick={() => navigate('/drills')}>Drills</button>
      </div>
      {error && <div className="alert error">Could not load charts: {error}</div>}

      <section className="panel">
        <h2>Look up a spot</h2>
        <div className="form-grid">
          <label>Game
            <select value={q.gameType} onChange={(e) => {
              const gameType = e.target.value as 'cash' | 'tournament';
              set({ gameType, depth: gameType === 'cash' ? '100' : '25', openTo: gameType === 'cash' ? '2.5' : '2' });
            }}>
              <option value="cash">Cash</option>
              <option value="tournament">Tournament</option>
            </select>
          </label>
          <label>Players
            <select value={q.tableSize} onChange={(e) => {
              const size = Number(e.target.value);
              const positions = preflopOrder(size);
              set({ tableSize: size, heroPosition: positions.at(-3) ?? positions[0], scenario: isLimpLine(q.scenario) ? 'vs-open' : q.scenario });
            }}>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>Situation
            <select value={q.scenario} onChange={(e) => {
              const scenario = e.target.value as Scenario;
              if (isLimpLine(scenario)) {
                const sb = q.tableSize === 2 ? 'BTN/SB' : 'SB';
                set({ scenario, heroPosition: scenario === 'vs-limp' ? 'BB' : sb,
                  villainPosition: scenario === 'vs-limp' ? sb : 'BB' });
              } else set({ scenario });
            }}>
              {SCENARIOS.map((s) => <option key={s} value={s}>{scenarioLabel(s)}</option>)}
            </select>
          </label>
          <label>Hero position
            <select value={q.heroPosition} onChange={(e) => set({ heroPosition: e.target.value })}>
              {order.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          {q.scenario !== 'open' && (
            <label>{isLimpLine(q.scenario) ? 'Opponent' : facesOpening ? 'Opener' : '3-bettor'}
              <select value={villains.includes(q.villainPosition) ? q.villainPosition : ''} onChange={(e) => set({ villainPosition: e.target.value })}>
                <option value="">Choose…</option>
                {villains.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          )}
          <label>Effective stack (BB)
            <input value={q.depth} onChange={(e) => set({ depth: e.target.value })} />
          </label>
          {(q.scenario === 'vs-open' || q.scenario === 'vs-3bet') && (
            <label>{q.scenario === 'vs-open' ? 'Open to (BB)' : 'Hero opened to (BB)'}
              <input value={q.openTo} onChange={(e) => set({ openTo: e.target.value })} />
            </label>
          )}
          {(q.scenario === 'vs-3bet' || q.scenario === 'vs-iso') && (
            <label>{q.scenario === 'vs-iso' ? 'Iso-raise to (BB)' : '3-bet to (BB)'}
              <input value={q.threeBetTo} onChange={(e) => set({ threeBetTo: e.target.value })} />
            </label>
          )}
        </div>
        {charts && (match ? (
          <div className="alert ok lookup-result">
            <strong>{match.chart.name}</strong> — {spotLabel(match.chart.spot)}{' '}
            {match.chart.spot.tableSize !== query.tableSize && <span className="muted">{match.chart.spot.tableSize}-max reference for {query.tableSize} players.{' '}</span>}
            {match.depthDifference ? <span className="muted">Closest chart for {formatBB(query.depth!)} effective.</span> : null}{' '}
            <button type="button" className="primary" onClick={() => navigate(`/charts/${match.chart.id}`)}>Open chart</button>{' '}
            <button type="button" onClick={() => navigate(`/drill/${match.chart.id}`)}>Drill it</button>
          </div>
        ) : (
          <div className="alert warning lookup-result">
            <strong>Uncovered spot.</strong> {uncoveredReason(all, query)}.{' '}
            {newSpot && validateSpot(newSpot).length === 0 && <button type="button" onClick={() => navigate(`/charts/new?spot=${encodeSpot(newSpot)}`)}>Create a chart for this spot</button>}
            {otherSizes.length > 0 && <ul>{otherSizes.map((chart) => <li key={chart.id}><a href={`#/charts/${chart.id}`}>{spotLabel(chart.spot)}</a></li>)}</ul>}
          </div>
        ))}
      </section>

      {active && <Coverage active={active} groups={grouped} onChange={(coverage) => setBrowser((prev) => ({ ...prev, coverage }))} />}

      <details className="panel">
        <summary>Preflop study assumptions and sources</summary>
        <p>Cash, multiway tournament, and 15–25 BB heads-up charts are study approximations. The heads-up tournament charts at 5–10 BB solve the restricted push/fold game. Both heads-up tournament sets use chip EV, a 1 BB big-blind ante and a 0.5 BB small blind.</p>
        <ul>{Object.values(PREFLOP_STUDY_SOURCES).map(({ title, url }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>)}</ul>
        <h3>Heads-up sources</h3>
        <ul>{[...Object.values(HEADS_UP_STUDY_SOURCES), ...HEADS_UP_TOURNAMENT_SOURCES].map(({ title, url }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>)}</ul>
        <h3>7-max tournament sources</h3>
        <ul>{SEVEN_MAX_STUDY_SOURCES.map(({ title, url }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>)}</ul>
      </details>

      {active && (
        <section className="panel">
          <h2>{groupLabel(active)}</h2>
          <table className="library">
            <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th>Revision</th><th /></tr></thead>
            <tbody>
              {active.charts.map((r) => (
                <tr key={r.chart.id}>
                  <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a></td>
                  <td>{spotLabel(r.chart.spot)}</td>
                  <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                  <td>rev {r.revision}{r.note ? <span className="muted"> · {r.note}</span> : null}</td>
                  <td className="row-buttons">
                    <button type="button" onClick={() => navigate(`/drill/${r.chart.id}`)}>Drill</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

/** Hero position × opponent position matrix; empty cells are uncovered spots. */
function Coverage({ active, groups, onChange }: { active: ChartGroup; groups: ChartGroup[]; onChange: (key: string) => void }) {
  const { gameType, tableSize, depth } = active;
  const order = preflopOrder(tableSize);
  const mine = active.charts.map((r) => r.chart);
  const base = { gameType, tableSize, depth, openTo: null, threeBetTo: null };
  const cell = (hero: string, scenario: Scenario, villain: string | null, showMissing = true) => {
    const found = mine.filter((c) => c.spot.heroPosition === hero && c.spot.scenario === scenario && c.spot.villainPosition === villain);
    if (found.length) {
      return found.sort((a, b) => (a.spot.openTo ?? 0) - (b.spot.openTo ?? 0) || (a.spot.threeBetTo ?? 0) - (b.spot.threeBetTo ?? 0)).map((c) => {
        const openSize = formatBB(c.spot.openTo ?? 0);
        const onlyShove = c.options.length === 2 && c.options.some((option) => isAllIn(option, c.spot));
        const raiseSize = formatBB(c.spot.threeBetTo ?? 0);
        const label = { open: onlyShove ? 'Shove/fold' : 'Chart', 'vs-open': openSize, 'vs-3bet': `${openSize} → ${raiseSize}`,
          'vs-limp': 'Limp', 'vs-iso': `Limp → ${raiseSize}` }[c.spot.scenario];
        return <a key={c.id} href={`#/charts/${c.id}`} className="cov-link" title={spotLabel(c.spot)}>{label}</a>;
      });
    }
    if (!showMissing) return null;
    const defaultOpen = gameType === 'cash' ? 250 : 200;
    const spot: ChartSpot = { ...base, heroPosition: hero, scenario, villainPosition: villain,
      openTo: scenario === 'open' ? null : defaultOpen, threeBetTo: scenario === 'vs-3bet' ? defaultOpen * 3 : null };
    return <a href={`#/charts/new?spot=${encodeSpot(spot)}`} className="cov-missing" title="Uncovered — create a chart">— uncovered</a>;
  };
  return (
    <section className="panel">
      <div className="row">
        <h2>Coverage</h2>
        <select aria-label="Coverage table" value={active.key} onChange={(e) => onChange(e.target.value)}>
          {groups.map((group) => <option key={group.key} value={group.key}>{groupLabel(group)}</option>)}
        </select>
      </div>
      <p className="muted small">Rows are the hero. The column names the opponent. Links show the size faced. For a 3-bet, the arrow connects the open size to the 3-bet size.</p>
      <div className="coverage-wrap">
        <table className="coverage">
          <thead>
            <tr><th>Hero</th><th>Opening</th>{order.map((p) => <th key={p}>vs {p}</th>)}</tr>
          </thead>
          <tbody>
            {order.map((hero, hi) => (
              <tr key={hero}>
                <th>{hero}</th>
                <td>{hi === order.length - 1 ? <span className="muted">n/a</span> : cell(hero, 'open', null)}</td>
                {order.map((v, vi) => (
                  <td key={v}>
                    {v === hero ? '' : vi < hi
                      ? <span className="cov-cell"><span className="cov-kind">open</span>{cell(hero, 'vs-open', v)}{cell(hero, 'vs-limp', v, false)}</span>
                      : hi === order.length - 1 ? <span className="muted">n/a</span>
                      : <span className="cov-cell"><span className="cov-kind">raise</span>{cell(hero, 'vs-3bet', v)}{cell(hero, 'vs-iso', v, false)}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
