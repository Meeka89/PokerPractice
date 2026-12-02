import { describe, expect, it } from 'vitest';
import { classFrequencies, validateChart } from './charts.ts';
import { buildDrillHand } from './drill.ts';
import { BUILT_IN_PRESETS } from './hand.ts';
import { headsUpCharts } from './headsUpCharts.ts';
import { headsUpTournamentCharts } from './headsUpTournamentCharts.ts';
import { defaultProfiles, type ProfileRevision } from './opponents.ts';
import { reviewPracticeDecision } from './practiceReview.ts';
import { advance, chartSpotConfig, createSimulation, freshDealConfig, heroAct } from './sim.ts';
import { replayHand } from './replay.ts';
import type { Card, OpponentType } from './types.ts';

const now = '2026-11-28T00:00:00Z';
const charts = headsUpCharts(now).map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
const tournament = headsUpTournamentCharts(now).map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
const profiles = Object.fromEntries(defaultProfiles(now).map((profile) => [profile.id, {
  profile, revision: 1, savedAt: now, note: '',
}])) as Record<OpponentType, ProfileRevision>;

function start(game: 'cash' | 'tournament', heroPosition: string, stack: number, cards: [Card, Card], seed = 1) {
  const settings = BUILT_IN_PRESETS.find((p) => p.settings.game.type === game)!.settings;
  const config = freshDealConfig({
    id: 'heads-up', profiles, defaultType: 'regular', seed, stack, heroPosition, settings: { ...settings, tableSize: 2 },
  });
  config.knownHole[config.heroSeat === 1 ? 2 : 1] = cards;
  config.preflopCharts = charts;
  return config;
}

describe('heads-up preflop charts', () => {
  it('has legal options in all 15 charts and prices the 5 BB ante defense correctly', () => {
    expect(charts).toHaveLength(15);
    for (const { chart } of charts) expect(validateChart(chart), chart.id).toEqual([]);
    const { chart } = charts.find((r) => r.chart.id === 'starter-hu-tournament-5-vs-open')!;
    const table = buildDrillHand(chart.spot, ['As', 'Ah']);
    expect(table.legal).toMatchObject({ toCall: 300, callIsAllIn: true, canAggress: false });
    expect(classFrequencies(chart, 'AA')).toEqual({ fold: 0, call: 100 });
    expect(classFrequencies(chart, '32o')).toEqual({ fold: 100, call: 0 });
  });

  it('samples a mixed cash open with a reproducible seed and records the chart revision', () => {
    const decisions = Array.from({ length: 24 }, (_, seed) => {
      const config = start('cash', 'BB', 10000, ['Qh', '3d'], seed);
      const sim = createSimulation(config);
      advance(sim, profiles);
      const copy = createSimulation(config);
      advance(copy, profiles);
      expect(sim.hand.actions).toEqual(copy.hand.actions);
      expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{
        actionIndex: 0, chartId: 'starter-hu-cash-100-open', chartRevision: 1,
      }] });
      return sim.hand.actions[0];
    });
    expect(decisions).toContainEqual({ seat: 2, type: 'raise', to: 250 });
    expect(decisions).toContainEqual({ seat: 2, type: 'fold' });
  });

  it('uses the 2.5 BB cash matchup and falls back for other sizes and after the flop', () => {
    const config = start('cash', 'BTN/SB', 10000, ['As', 'Ah']);
    const sim = createSimulation(config);
    advance(sim, profiles);
    heroAct(sim, { seat: 2, type: 'raise', to: 250 }, profiles);
    expect(sim.hand.actions.at(-1)).toEqual({ seat: 1, type: 'raise', to: 1000 });
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{
      actionIndex: 1, chartId: 'starter-hu-cash-100-vs-open', chartRevision: 1,
    }] });
    heroAct(sim, { seat: 2, type: 'call' }, profiles);
    expect(sim.hand.board.length).toBeGreaterThanOrEqual(3);
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{ actionIndex: 1 }] });

    const other = createSimulation(config);
    advance(other, profiles);
    heroAct(other, { seat: 2, type: 'raise', to: 300 }, profiles);
    expect(other.hand.origin).not.toHaveProperty('opponentChartActions');
  });

  it('matches the ante-adjusted stack against either shorter seat and returns excess chips', () => {
    const raise = start('tournament', 'BB', 500, ['As', 'Ah']);
    raise.seats[1].stack = 1200;
    const sim = createSimulation(raise);
    const next = advance(sim, profiles);
    expect(next.replay.next).toMatchObject({ toCall: 300, callIsAllIn: true, canAggress: false });
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{ chartId: 'starter-hu-tournament-5-open' }] });
    const result = heroAct(sim, { seat: 1, type: 'call' }, profiles);
    expect(result).toMatchObject({ kind: 'done', replay: { outcome: { pots: [{ amount: 900 }], net: { 1: -500, 2: 500 } } } });

    const call = start('tournament', 'BTN/SB', 500, ['As', 'Ah']);
    call.seats[0].stack = 1200;
    const defend = createSimulation(call);
    advance(defend, profiles);
    heroAct(defend, { seat: 2, type: 'raise', to: 500 }, profiles);
    expect(defend.hand.actions.at(-1)).toEqual({ seat: 1, type: 'call' });
    expect(defend.hand.origin).toMatchObject({ opponentChartActions: [{ chartId: 'starter-hu-tournament-6-vs-open' }] });
  });
});

describe('15–25 BB heads-up tournament charts', () => {
  const reference = (depth: number, suffix: string) => tournament.find(({ chart }) => chart.id === `starter-hu-tournament-${depth}-${suffix}`)!;

  it.each([15, 20, 25])('builds every %i BB spot and prices each of its three all-in calls', (depth) => {
    const entries = tournament.filter(({ chart }) => chart.spot.depth === depth * 100);
    expect(entries).toHaveLength(8);
    for (const { chart } of entries) expect(validateChart(chart), chart.id).toEqual([]);
    for (const [line, committed] of [['vs-open-jam', 2], ['vs-iso-jam', 2], ['vs-3bet-jam', 3]] as const) {
      const { chart } = reference(depth, line);
      const { hand, heroSeat, villainSeat, legal } = buildDrillHand(chart.spot, ['As', 'Ah']);
      expect(legal).toMatchObject({ toCall: (depth - committed) * 100, canAggress: false });
      expect(classFrequencies(chart, 'AA').call).toBe(100);
      expect(classFrequencies(chart, '32o').fold).toBe(100);
      hand.actions.push({ seat: heroSeat, type: 'call' });
      hand.holeCards[String(villainSeat)] = ['Ks', 'Kh'];
      hand.board = ['2c', '4c', '6c', '8c', 'Tc'];
      expect(replayHand(hand).outcome?.pots).toMatchObject([{ amount: (2 * depth - 1) * 100 }]);
    }
  });

  it.each([[15, 300, 500], [20, 350, 550], [25, 400, 600]])('plays the %i BB limp and min-raise lines through the simulator', (depth, iso, threeBet) => {
    for (const [type, to, expected, suffix] of [['call', undefined, iso, 'vs-limp'], ['raise', 200, threeBet, 'vs-open']] as const) {
      const config = start('tournament', 'BTN/SB', depth * 100, ['As', 'Ah']);
      const sim = createSimulation({ ...config, preflopCharts: tournament });
      advance(sim, profiles);
      const result = heroAct(sim, { seat: config.heroSeat, type, to }, profiles);
      expect(result).toMatchObject({ kind: 'hero' });
      expect(sim.hand.actions[1]).toMatchObject({ type: 'raise', to: expected });
      expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{ chartId: reference(depth, suffix).chart.id, actionIndex: 1 }] });
    }
  });

  it('drills and grades a free BB check, and samples only the chart’s range on a targeted limp', () => {
    const rev = reference(20, 'vs-limp');
    const table = buildDrillHand(rev.chart.spot, ['3s', '2d']);
    expect(table.legal).toMatchObject({ canCheck: true, canFold: false, canCall: false });
    expect(reviewPracticeDecision(table.hand, replayHand(table.hand), { seat: table.heroSeat, type: 'check' }, { charts: tournament, profiles }))
      .toMatchObject({ frequency: 100, reference: expect.stringContaining('BB vs BTN/SB limp') });

    const config = chartSpotConfig({
      id: 'targeted', seed: 11, profiles, defaultType: 'regular',
      spot: rev.chart.spot, chartId: rev.chart.id, chartRevision: rev.revision, label: rev.chart.name,
    });
    const sim = createSimulation({ ...config, preflopCharts: tournament });
    expect(sim.notes.join(' ')).toContain('BTN/SB first in (rev 1)');
    expect(sim.hand.actions).toEqual([{ seat: sim.hand.buttonSeat, type: 'call' }]);
    expect(sim.hand.origin).not.toHaveProperty('opponentChartActions');
  });

  it('uses the ante-adjusted 25 BB iso-shove chart even if the BB covers', () => {
    const config = start('tournament', 'BB', 2400, ['As', 'Ah'], 1);
    config.seats[0].stack = 3000;
    config.prior = [{ seat: 2, type: 'call' }];
    const sim = createSimulation({ ...config, preflopCharts: tournament });
    const status = advance(sim, profiles);
    expect(status.kind).toBe('hero');
    const result = heroAct(sim, { seat: 1, type: 'raise', to: 2900 }, profiles);
    expect(result).toMatchObject({ kind: 'done', replay: { outcome: { pots: [{ amount: 4900 }] } } });
    expect(sim.hand.actions[2]).toEqual({ seat: 2, type: 'call' });
    expect(sim.hand.origin).toMatchObject({ opponentChartActions: [{ chartId: reference(25, 'vs-iso-jam').chart.id, actionIndex: 2 }] });
  });
});
