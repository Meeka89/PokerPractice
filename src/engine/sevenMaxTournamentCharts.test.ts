import { describe, expect, it } from 'vitest';
import { classFrequencies, matchChart, validateChart } from './charts.ts';
import { buildDrillHand } from './drill.ts';
import { BUILT_IN_PRESETS } from './hand.ts';
import { defaultProfiles, type ProfileRevision } from './opponents.ts';
import { preflopOrder, sbSeat } from './positions.ts';
import { reviewPracticeDecision } from './practiceReview.ts';
import { replayHand } from './replay.ts';
import { SEVEN_MAX_35_CALL_RANGES } from './sevenMax35TournamentCalls.ts';
import { sevenMaxDeepTournamentCharts } from './sevenMaxDeepTournamentCharts.ts';
import { SEVEN_MAX_CALL_RANGES } from './sevenMaxTournamentCalls.ts';
import { sevenMaxTournamentCharts, withSevenMaxCallRanges } from './sevenMaxTournamentCharts.ts';
import { advance, createSimulation, freshDealConfig, heroAct } from './sim.ts';
import type { OpponentType } from './types.ts';

const now = '2026-11-29T00:00:00Z';
const charts = withSevenMaxCallRanges(sevenMaxTournamentCharts(now), SEVEN_MAX_CALL_RANGES);
const refs = charts.map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
const find = (suffix: string) => charts.find((chart) => chart.id === `starter-mtt-7max-${suffix}`)!;

it('uses 25 BB frequencies at 24 BB and sizes a big-blind reshove from the actual stack', () => {
  const defense = find('25-bb-vs-btn');
  const table = buildDrillHand(defense.spot, ['Th', 'Td']);
  table.hand.seats.forEach((seat) => { seat.stack = 2400; });
  const replay = replayHand(table.hand);
  expect(replay.next?.maxTo).toBe(2300);
  const review = reviewPracticeDecision(table.hand, replay, { seat: table.heroSeat, type: 'raise', to: 2300 }, { charts: refs });
  expect(review).toMatchObject({
    chart: { id: defense.id, revision: 1 }, frequency: 50, explanation: expect.stringContaining('24 BB'),
    alternatives: [{ label: '3-bet to 6 BB', frequency: 50 }, { label: 'All-in (23 BB)', frequency: 50 }],
  });

  const twenty = find('20-bb-vs-btn');
  expect(matchChart(charts, { ...defense.spot, depth: 2400 })?.chart.id).toBe(defense.id);
  expect(matchChart(charts, { ...twenty.spot, depth: 2000 })?.chart.id).toBe(twenty.id);
});

it.each([[1150, 10], [1200, 10], [1350, 15]])('uses the nearest 7-max call chart at %i hundredths of a BB', (depth, referenceDepth) => {
  const defense = find(`${referenceDepth}-bb-vs-btn-jam`);
  const table = buildDrillHand(defense.spot, ['As', 'Ad']);
  table.hand.seats.forEach((seat) => { seat.stack = depth; });
  table.hand.actions.find((action) => action.type === 'raise')!.to = depth;
  const replay = replayHand(table.hand);
  expect(replay.next).toMatchObject({ toCall: depth - 200, callIsAllIn: true });
  expect(reviewPracticeDecision(table.hand, replay, { seat: table.heroSeat, type: 'call' }, { charts: refs })).toMatchObject({
    chart: { id: defense.id, revision: 1 }, frequency: 100,
  });
});
const profiles = Object.fromEntries(defaultProfiles(now).map((profile) => [profile.id, {
  profile, revision: 1, savedAt: now, note: '',
}])) as Record<OpponentType, ProfileRevision>;

it('sizes the simulated button shove at 24 BB and reviews it with the 25 BB call chart', () => {
  const config = freshDealConfig({ id: 'rounded-shove', seed: 1, profiles, defaultType: 'regular',
    settings: { ...BUILT_IN_PRESETS[1].settings, tableSize: 7 }, heroPosition: 'BB', stack: 2400 });
  config.prior = [3, 4, 5, 6].map((seat) => ({ seat, type: 'fold' }));
  config.knownHole = { 7: ['2s', '2c'], 1: ['7d', '2h'], 2: ['As', 'Ad'] };
  const sim = createSimulation({ ...config, preflopCharts: refs });
  expect(advance(sim, profiles).kind).toBe('hero');
  expect(sim.hand.actions[4]).toEqual({ seat: 7, type: 'raise', to: 2400 });
  expect(sim.hand.origin).toMatchObject({ opponentChartActions: [
    { chartId: find('25-btn-open').id, depthDifference: -100 },
    { chartId: find('25-sb-vs-btn-jam').id, depthDifference: -100 },
  ] });
  const replay = replayHand(sim.hand);
  expect(replay.next).toMatchObject({ toCall: 2200, callIsAllIn: true });
  expect(reviewPracticeDecision(sim.hand, replay, { seat: 2, type: 'call' }, { charts: refs }))
    .toMatchObject({ frequency: 100, reference: expect.stringContaining('7-max 25 BB · BB vs BTN open shove') });
});

describe('seven-handed tournament charts', () => {
  it('builds all 399 charts with distinct, legal spots, including LJ and every matchup', () => {
    expect(charts).toHaveLength(399);
    expect(new Set(charts.map(({ id }) => id)).size).toBe(399);
    expect(new Set(charts.map(({ spot }) => JSON.stringify(spot))).size).toBe(399);
    for (const chart of charts) expect(validateChart(chart), chart.id).toEqual([]);
    const seats = preflopOrder(7);
    expect(seats).toEqual(['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);

    for (const depth of [500, 1000, 1500, 2000, 2500]) {
      const group = charts.filter(({ spot }) => spot.depth === depth);
      expect(group).toHaveLength(depth === 500 ? 69 : depth < 2000 ? 72 : 93);
      for (const [i, opener] of seats.slice(0, -1).entries()) {
        expect(group.some(({ spot }) => spot.scenario === 'open' && spot.heroPosition === opener)).toBe(true);
        for (const defender of seats.slice(i + 1)) {
          const openTo = opener === 'SB' && depth > 500 ? 250 : 200;
          for (const size of [openTo, depth]) expect(matchChart(group, {
            gameType: 'tournament', tableSize: 7, depth, heroPosition: defender, villainPosition: opener,
            scenario: 'vs-open', openTo: size, threeBetTo: null,
          }), `${opener} vs ${defender} at ${size}`).not.toBeNull();
          const jam = defender === 'BB' ? depth - 100 : depth;
          expect(matchChart(group, { gameType: 'tournament', tableSize: 7, depth, heroPosition: opener,
            villainPosition: defender, scenario: 'vs-3bet', openTo, threeBetTo: jam })).not.toBeNull();
        }
      }
    }
  });

  it('uses the posted ante and folded small blind in a 5 BB UTG shove call-off', () => {
    const chart = find('5-bb-vs-utg-jam');
    const table = buildDrillHand(chart.spot, ['As', 'Ah']);
    expect(table.legal).toMatchObject({ toCall: 300, canAggress: false, callIsAllIn: true });
    expect(table.state.dead).toBe(100);
    expect(classFrequencies(chart, 'AA').call).toBe(100);
    expect(classFrequencies(chart, '32o').fold).toBe(100);
    const call = { seat: table.heroSeat, type: 'call' as const };
    const result = replayHand({ ...table.hand, actions: [...table.hand.actions, call] });
    expect(result.frames.at(-1)?.potTotal).toBe(950);
    expect(chart.provenance.note).toContain('blocker-weighted showdown equity');
  });

  it('keeps 7-max lookup separate and uses a chart for the BB after the table folds to a limp', () => {
    const limp = find('20-bb-vs-sb-limp');
    expect(matchChart(charts, { ...limp.spot, tableSize: 6 })).toBeNull();
    const drill = buildDrillHand(limp.spot, ['3s', '2d']);
    expect(drill.legal).toMatchObject({ canCheck: true, canCall: false, canFold: false });
    const review = reviewPracticeDecision(drill.hand, replayHand(drill.hand), { seat: drill.heroSeat, type: 'check' }, { charts: refs, profiles });
    expect(review?.reference).toContain('7-max 20 BB · BB vs SB limp');

    const config = freshDealConfig({ id: '7-max', seed: 1, profiles, defaultType: 'regular',
      settings: { ...BUILT_IN_PRESETS[1].settings, tableSize: 7 }, heroPosition: 'SB', stack: 2000 });
    config.prior = drill.hand.actions.slice(0, -1);
    config.knownHole[String(drill.heroSeat)] = ['As', 'Ah'];
    const sim = createSimulation({ ...config, preflopCharts: refs });
    expect(advance(sim, profiles).kind).toBe('hero');
    expect(heroAct(sim, { seat: config.heroSeat, type: 'call' }, profiles)).toMatchObject({ kind: 'hero' });
    expect(sim.hand.actions.at(-1)).toEqual({ seat: drill.heroSeat, type: 'raise', to: 350 });
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{ chartId: limp.id, chartRevision: 1, actionIndex: 6 }] });
  });
});

describe('deep seven-handed tournament charts', () => {
  const deepCharts = withSevenMaxCallRanges(sevenMaxDeepTournamentCharts(now), SEVEN_MAX_35_CALL_RANGES);
  const deepRefs = deepCharts.map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
  const positions = preflopOrder(7);

  it.each([3500, 5000, 10000])('builds every legal study spot at depth %i and matches the whole raise line', (depth) => {
    const group = deepCharts.filter(({ spot }) => spot.depth === depth);
    expect(group).toHaveLength(depth === 3500 ? 56 : 50);
    expect(new Set(group.map(({ spot }) => JSON.stringify(spot))).size).toBe(group.length);
    for (const chart of group) expect(validateChart(chart), chart.id).toEqual([]);
    for (const [i, opener] of positions.slice(0, -1).entries()) {
      const open = group.find(({ spot }) => spot.scenario === 'open' && spot.heroPosition === opener)!;
      const openTo = open.options.find(({ kind }) => kind === 'raise')!.to;
      for (const defender of positions.slice(i + 1)) {
        const response = matchChart(group, { ...open.spot, scenario: 'vs-open', heroPosition: defender, villainPosition: opener, openTo });
        const threeBetTo = response?.chart.options.find(({ kind }) => kind === 'raise')?.to;
        expect(threeBetTo, `${opener} vs ${defender}`).toBeDefined();
        expect(matchChart(group, { ...open.spot, scenario: 'vs-3bet', villainPosition: defender, openTo, threeBetTo: threeBetTo! })).not.toBeNull();
      }
    }
  });

  it.each([[35, 210, 825, 1750], [50, 230, 925, 2050], [100, 250, 1300, 2850]])('plays and grades a %i BB button vs BB raise line', (depth, openTo, threeBetTo, fourBetTo) => {
    const chart = deepCharts.find(({ id }) => id === `starter-mtt-7max-${depth}-bb-vs-btn`)!;
    const table = buildDrillHand(chart.spot, ['Ks', 'Kh']);
    const config = freshDealConfig({ id: '7-max-deep', seed: 1, profiles, defaultType: 'regular',
      settings: { ...BUILT_IN_PRESETS[1].settings, tableSize: 7 }, heroPosition: 'BTN', stack: depth * 100 });
    config.prior = table.hand.actions.slice(0, 4);
    config.knownHole[String(config.heroSeat)] = ['As', 'Ad'];
    config.knownHole[String(sbSeat(config.buttonSeat, config.settings.tableSize))] = ['3s', '2d'];
    config.knownHole[String(table.heroSeat)] = ['Ks', 'Kh'];
    const sim = createSimulation({ ...config, preflopCharts: deepRefs });
    expect(advance(sim, profiles).kind).toBe('hero');
    expect(heroAct(sim, { seat: config.heroSeat, type: 'raise', to: openTo }, profiles)).toMatchObject({ kind: 'hero' });
    expect(sim.hand.actions.at(-1)).toEqual({ seat: table.heroSeat, type: 'raise', to: threeBetTo });
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: expect.arrayContaining([
      { chartId: chart.id, chartName: chart.name, chartRevision: 1, actionIndex: 6 },
    ]) });
    expect(reviewPracticeDecision(sim.hand, replayHand(sim.hand), { seat: config.heroSeat, type: 'raise', to: fourBetTo }, { charts: deepRefs, profiles }))
      .toMatchObject({ frequency: 100, reference: `7-max ${depth} BB · BTN vs BB 3-bet · chart revision 1` });
  });

  it('prices every modeled 35 BB shove with the correct ante and a separate response', () => {
    const at35 = deepCharts.filter(({ spot }) => spot.depth === 3500);
    const responses = at35.filter(({ id }) => id.endsWith('-jam'));
    expect(responses).toHaveLength(6);
    expect(Object.keys(SEVEN_MAX_35_CALL_RANGES)).toHaveLength(6);
    for (const chart of responses) {
      expect(chart.options.map(({ kind }) => kind)).toEqual(['fold', 'call']);
      expect(chart.provenance.note).toContain('blocker-weighted showdown equity');
      const table = buildDrillHand(chart.spot, ['As', 'Ah']);
      expect(table.legal).toMatchObject({ canCall: true, canAggress: false });
      expect(classFrequencies(chart, 'AA').call).toBe(100);
      const call = { seat: table.heroSeat, type: 'call' as const };
      const rep = replayHand({ ...table.hand, actions: [...table.hand.actions, call] });
      if (chart.id.endsWith('bb-vs-sb-jam')) {
        expect(table.legal.toCall).toBe(3300);
        expect(rep.frames.at(-1)?.potTotal).toBe(6900);
      }
      if (chart.id.endsWith('btn-vs-bb-3bet-jam')) {
        expect(table.legal.toCall).toBe(3190);
        expect(rep.frames.at(-1)?.potTotal).toBe(6950);
      }
    }
  });
});

describe('study-chart share by opponent type', () => {
  /** Share of opponents' preflop decisions that came from a chart across seeded 7-max deals with the hero in the BB. */
  function chartShare(type: OpponentType, raiseRate?: { value: number }) {
    let decisions = 0, charted = 0, raises = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const config = freshDealConfig({ id: `share-${type}-${seed}`, seed, profiles, defaultType: type,
        settings: { ...BUILT_IN_PRESETS[1].settings, tableSize: 7 }, heroPosition: 'BB', stack: 2500 });
      const sim = createSimulation({ ...config, preflopCharts: refs });
      advance(sim, profiles);
      const origin = sim.hand.origin;
      if (origin.kind !== 'simulated') throw new Error('Expected a simulated hand');
      const theirs = sim.hand.actions.filter((action) => action.seat !== config.heroSeat);
      decisions += theirs.length;
      raises += theirs.filter((action) => action.type === 'raise').length;
      charted += origin.opponentChartActions?.length ?? 0;
    }
    if (raiseRate) raiseRate.value = raises / decisions;
    return charted / decisions;
  }

  it('makes the maniac raise far more often than the rookie without using the charts', () => {
    const maniac = { value: 0 }, rookie = { value: 0 };
    expect(chartShare('maniac', maniac)).toBe(0);
    chartShare('rookie', rookie);
    expect(maniac.value).toBeGreaterThan(1.5 * rookie.value);
  });

  it('lets regulars follow the charts, unknowns part of the time, and rookies play their own ranges', () => {
    const [regular, unknown, rookie] = (['regular', 'unknown', 'rookie'] as const).map((type) => chartShare(type));
    expect(regular).toBeGreaterThan(0.9);
    expect(unknown).toBeGreaterThan(0.25);
    expect(unknown).toBeLessThan(0.75);
    expect(rookie).toBe(0);
  });

  it('keeps older profile revisions without a share following the charts every time', () => {
    const legacy = structuredClone(profiles);
    delete legacy.rookie.profile.assumptions.studyChartPct;
    const config = freshDealConfig({ id: 'legacy-rookie', seed: 3, profiles: legacy, defaultType: 'rookie',
      settings: { ...BUILT_IN_PRESETS[1].settings, tableSize: 7 }, heroPosition: 'BB', stack: 2500 });
    const sim = createSimulation({ ...config, preflopCharts: refs });
    advance(sim, legacy);
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: expect.arrayContaining([expect.objectContaining({ chartRevision: 1 })]) });
  });
});
