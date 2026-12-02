import { useEffect, useMemo, useRef, useState } from 'react';
import { runoutKey, type RunoutCounts, type RunoutInput } from '../engine/allInEquity.ts';
import { allInAdjustedNet, practiceResultBB, type PracticeResult, type ResultsBasis } from '../engine/practiceResults.ts';
import { api } from './api.ts';
import { navigate } from './App.tsx';
import { PracticeGraph } from './components/PracticeGraph.tsx';

const amounts = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const posted = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const equityPercent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
const countsLabel = new Intl.NumberFormat();
const bb = (value: number) => `${amounts.format(value)} BB`;
type ResultsSample = PracticeResult['sample'] | 'random' | 'custom';

function inSample(result: PracticeResult, sample: ResultsSample) {
  return sample === 'random' || sample === 'custom' ? result.tableSetup === sample : result.sample === sample;
}

function useRunouts(inputs: Map<string, RunoutInput>, enabled: boolean) {
  const cache = useRef(new Map<string, RunoutCounts>());
  const [counts, setCounts] = useState<ReadonlyMap<string, RunoutCounts>>(cache.current);
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
    if (!enabled) return;
    const missing = [...inputs.entries()].filter(([key]) => !cache.current.has(key));
    if (!missing.length) return;
    let worker: Worker;
    try {
      worker = new Worker(new URL('./practiceEquityWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      setError(true);
      return;
    }
    let index = 0;
    const next = () => {
      if (index === missing.length) return worker.terminate();
      const [key, cards] = missing[index++];
      worker.postMessage({ key, cards });
    };
    worker.onmessage = ({ data }: MessageEvent<{ key: string; counts: RunoutCounts }>) => {
      cache.current.set(data.key, data.counts);
      setCounts(new Map(cache.current));
      next();
    };
    worker.onerror = () => {
      worker.terminate();
      setError(true);
    };
    next();
    return () => worker.terminate();
  }, [inputs, enabled]);

  return { counts, error };
}

function replayPath(id: string) {
  return `/hand/${encodeURIComponent(id)}`;
}

export function PracticeResultsPage() {
  const [results, setResults] = useState<PracticeResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState<ResultsSample>('fresh');
  const [game, setGame] = useState('all');
  const [basis, setBasis] = useState<ResultsBasis>('net');
  const [adjusted, setAdjusted] = useState(true);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    api.practiceResults().then(setResults, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const detailsAvailable = !results || results.every((result) => typeof result.forcedPosts === 'number' && 'tableSetup' in result);
  const sampleFilter = detailsAvailable || sample === 'targeted' ? sample : 'fresh';
  const resultsBasis = detailsAvailable ? basis : 'net';
  const afterPosts = resultsBasis === 'after-posts';
  const rows = useMemo(() => (results ?? []).filter((result) => inSample(result, sampleFilter) && (game === 'all' || result.game === game))
    .map((result) => ({ ...result, key: result.allIn ? runoutKey(result.allIn.cards) : null })), [results, sampleFilter, game]);
  const inputs = useMemo(() => {
    const cards = new Map<string, RunoutInput>();
    for (const row of rows) if (row.key && row.allIn) cards.set(row.key, row.allIn.cards);
    return cards;
  }, [rows]);
  const { counts, error: equityError } = useRunouts(inputs, adjusted);
  const eligible = rows.filter(({ key }) => key !== null).length;
  const resolved = rows.filter(({ key }) => key !== null && counts.has(key)).length;
  const blindHands = rows.filter(({ heroPosition }) => ['SB', 'BB', 'BTN/SB'].includes(heroPosition)).length;
  const totalPosts = detailsAvailable ? rows.reduce((sum, row) => sum + row.forcedPosts / row.bigBlind, 0) : 0;
  const adjustedReady = adjusted && resolved === eligible;
  const points = useMemo(() => {
    let actual = 0;
    let expected = 0;
    return rows.map((row) => {
      const { net, allIn, key } = row;
      actual += practiceResultBB(row, net, resultsBasis);
      const runout = key ? counts.get(key) : undefined;
      const adjustedNet = allIn && runout ? allInAdjustedNet(allIn, runout) : net;
      expected += practiceResultBB(row, adjustedNet, resultsBasis);
      return { actual, adjusted: adjustedReady ? expected : null };
    });
  }, [rows, counts, adjustedReady, resultsBasis]);
  const last = points.at(-1);
  const selected = active ?? rows.length - 1;
  const hand = rows[selected];
  const selectedPoint = points[selected];
  const runout = hand?.key && adjusted ? counts.get(hand.key) : undefined;

  return (
    <div>
      <div className="toolbar"><h1>Practice results</h1><span className="spacer" /><a href="#/observed">Observed play</a></div>
      <section className="panel">
        <div className="form-grid">
          <label>Practice sample
            <select value={sampleFilter} onChange={(event) => { setSample(event.target.value as ResultsSample); setActive(null); }}>
              <option value="fresh">All fresh deals</option>
              {detailsAvailable && <><option value="random">Random deals</option><option value="custom">Custom deals</option></>}
              <option value="targeted">Targeted practice</option>
            </select>
          </label>
          <label>Game
            <select value={game} onChange={(event) => { setGame(event.target.value); setActive(null); }}>
              <option value="all">Cash and tournaments</option><option value="cash">Cash</option><option value="tournament">Tournament</option>
            </select>
          </label>
          {detailsAvailable && <label>Chart view
            <select value={resultsBasis} onChange={(event) => setBasis(event.target.value as ResultsBasis)}>
              <option value="net">Actual net</option><option value="after-posts">After forced posts</option>
            </select>
          </label>}
        </div>
        <label className="inline"><input type="checkbox" checked={adjusted} onChange={(event) => setAdjusted(event.target.checked)} /> All-in-adjusted chip EV</label>
        {afterPosts && <p className="muted small">This view starts from your stack after blinds and antes were posted. Use Actual net for your full profit or loss.</p>}
        {sampleFilter === 'targeted' && <p className="muted small">Results cover the whole hand, including any betting before you took control.</p>}
        {!detailsAvailable && <p className="muted small">Restart the local app to load table setup and forced-post details.</p>}
      </section>
      {error && <p className="alert error">Could not load practice results. {error}</p>}
      {!results && !error && <p>Loading practice results…</p>}
      {results && !last && <p>No completed practice hands with a known result in this sample.</p>}
      {last && hand && selectedPoint && (
        <section className="panel" aria-label="Practice results graph">
          <div className="practice-legend">
            <span><i aria-hidden="true" /> {afterPosts ? 'After forced posts' : 'Actual net'} <strong>{bb(last.actual)}</strong></span>
            {adjusted && <span className="practice-adjusted"><i aria-hidden="true" /> All-in-adjusted chip EV
              {last.adjusted !== null && <strong>{bb(last.adjusted)}</strong>}
            </span>}
          </div>
          <p className="muted small" role="status">{rows.length} completed {rows.length === 1 ? 'hand' : 'hands'}.
            {adjusted && (adjustedReady ? ` Adjusted ${eligible} of ${rows.length} ${rows.length === 1 ? 'hand' : 'hands'}.`
              : equityError ? ' The adjusted line could not be calculated.' : ` Calculating all-in equity for ${resolved} of ${eligible} eligible hands.`)}
          </p>
          {detailsAvailable && <p className="muted small">{blindHands} of {rows.length} in the blinds · {posted.format(totalPosts)} BB posted in blinds and antes</p>}
          <PracticeGraph points={points} selected={selected} adjusted={adjustedReady && eligible > 0} axisLabel={afterPosts ? 'BB after forced posts' : 'Net BB'}
            onSelect={setActive} onOpen={(index) => navigate(replayPath(rows[index].id))} />
          <div className="practice-selection">
            <div className="row wrap">
              <span>Hand {selected + 1} of {rows.length}</span>
              {rows.length > 1 && <input type="range" min={1} max={rows.length} value={selected + 1} aria-label="Hand on graph"
                onChange={(event) => setActive(Number(event.target.value) - 1)} />}
              <strong>{hand.label || 'Practice hand'}</strong>
              {detailsAvailable && <span className="muted">{hand.heroPosition} · {posted.format(hand.forcedPosts / hand.bigBlind)} BB posted</span>}
              <a href={`#${replayPath(hand.id)}`}>Open replay</a>
            </div>
            <p className="small">Actual hand result <strong>{bb(hand.net / hand.bigBlind)}</strong>
              {afterPosts && <> · After posts <strong>{bb(practiceResultBB(hand, hand.net, resultsBasis))}</strong></>}
              {' '}· Cumulative <strong>{bb(selectedPoint.actual)}</strong>
              {selectedPoint.adjusted !== null && <> · Adjusted cumulative <strong>{bb(selectedPoint.adjusted)}</strong></>}
            </p>
            {hand.allIn && runout && (
              <p className="small">{equityPercent.format((runout.wins + runout.ties / 2) / runout.boards)} equity at {hand.allIn.street} betting closure
                {' '}across {countsLabel.format(runout.boards)} possible boards. Adjusted hand result <strong>{bb(practiceResultBB(hand, allInAdjustedNet(hand.allIn, runout), resultsBasis))}</strong>.
              </p>
            )}
          </div>
          {adjusted && <p className="muted small">Adjusts heads-up all-ins before the river using the two hands shown and the board at betting closure. Folded cards are treated as unknown. Other hands use the plotted result.</p>}
        </section>
      )}
    </div>
  );
}
