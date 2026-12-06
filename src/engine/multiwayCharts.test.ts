import { describe, expect, it } from 'vitest';
import { chartDefaultAction, isMultiwayLine, matchChart, optionLabel, uncoveredReason, validateChart, type Chart } from './charts.ts';
import { preflopDecisions } from './decisions.ts';
import { buildDrillHand } from './drill.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { multiwayCharts, sixMaxBlindLimpCharts } from './multiwayCharts.ts';
import { sevenMaxTournamentCharts } from './sevenMaxTournamentCharts.ts';
import type { HandAction, HandRecord } from './types.ts';

const now = '2026-12-03T00:00:00.000Z';
const charts = multiwayCharts(now);
const byId = (id: string) => charts.find((chart) => chart.id === id)!;
const cash = BUILT_IN_PRESETS.find((p) => p.settings.game.type === 'cash')!.settings;
const tournament = BUILT_IN_PRESETS.find((p) => p.settings.game.type === 'tournament')!.settings;
const f = (seat: number): HandAction => ({ seat, type: 'fold' });
const r = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });
const c = (seat: number): HandAction => ({ seat, type: 'call' });

/** A hand at the given table with the hero acting after the listed actions. */
function decision(settings: typeof cash, heroSeat: number, actions: HandAction[], heroAction: HandAction['type'] = 'fold') {
  const hand: HandRecord = { ...newHand(settings, 'h'), heroSeat, holeCards: { [heroSeat]: ['As', 'Kd'] }, actions: [...actions, { seat: heroSeat, type: heroAction }] };
  return preflopDecisions(hand).at(-1)!;
}

describe('multiway study charts', () => {
  it('are all valid, uniquely keyed, and replay to their own spot from a drill', () => {
    const keys = new Set<string>();
    for (const chart of charts) {
      expect(validateChart(chart), chart.id).toEqual([]);
      const { gameType, tableSize, heroPosition, scenario, depth, openTo, threeBetTo, others } = chart.spot;
      const key = JSON.stringify([gameType, tableSize, heroPosition, scenario, depth, openTo, threeBetTo, others]);
      expect(keys.has(key), chart.id).toBe(false);
      keys.add(key);
      // Deal the drill, let the hero take the default action, and classify the decision as a review would.
      const table = buildDrillHand(chart.spot, ['As', 'Kd']);
      const action = chartDefaultAction(chart.spot);
      const hand = { ...table.hand, actions: [...table.hand.actions, { seat: table.heroSeat, type: action } as HandAction] };
      const [d] = preflopDecisions(hand);
      expect(d.spot?.scenario, chart.id).toBe(scenario);
      expect(matchChart(charts, d.spot!)?.chart.id, chart.id).toBe(chart.id);
    }
    expect(charts.length).toBeGreaterThan(300);
  });

  it('lets the big blind check behind limpers and labels the small blind completing', () => {
    const bb = byId('starter-mtt-7max-20-bb-vs-limpers-1');
    expect(chartDefaultAction(bb.spot)).toBe('check');
    expect(bb.options.map((o) => o.kind)).toEqual(['check', 'raise', 'raise']);
    expect(bb.frequencies['72o']).toEqual({ check: 100 });
    const sb = byId('starter-mtt-7max-20-sb-vs-limpers-1');
    expect(optionLabel(sb.options.find((o) => o.kind === 'call')!, sb.spot)).toBe('Complete');
    expect(optionLabel(byId('starter-mtt-7max-20-btn-vs-limpers-1').options.find((o) => o.kind === 'call')!, byId('starter-mtt-7max-20-btn-vs-limpers-1').spot)).toBe('Limp behind');
  });

  it('matches one or more limpers, and two or more to the 2+ chart', () => {
    // Six-max cash, button on seat 6: 1 SB, 2 BB, 3 UTG, 4 HJ, 5 CO, 6 BTN.
    expect(matchChart(charts, decision(cash, 6, [c(3), f(4), f(5)]).spot!)?.chart.id).toBe('starter-cash-btn-vs-limpers-1');
    expect(matchChart(charts, decision(cash, 6, [c(3), c(4), c(5)]).spot!)?.chart.id).toBe('starter-cash-btn-vs-limpers-2');
    const bigBlind = decision(cash, 2, [c(3), c(4), f(5), f(6), c(1)], 'check');
    expect(bigBlind.spot).toMatchObject({ heroPosition: 'BB', scenario: 'vs-limpers', others: 3 });
    expect(matchChart(charts, bigBlind.spot!)?.chart.id).toBe('starter-cash-bb-vs-limpers-2');
  });

  it('keeps the small blind limp against the big blind on the blind-versus-blind chart', () => {
    const d = decision({ ...tournament, tableSize: 7 }, 2, [f(3), f(4), f(5), f(6), f(7), c(1)], 'check');
    expect(d.spot).toMatchObject({ scenario: 'vs-limp', villainPosition: 'SB' });
  });

  it('matches raise sizes within the band and explains sizes outside it', () => {
    // Seven-handed tournament, button on seat 7: 1 SB, 2 BB, 3 UTG, 4 LJ, 5 HJ, 6 CO, 7 BTN; 20 BB stacks.
    const t20 = { ...tournament, tableSize: 7, defaultStack: 2000 };
    for (const size of [300, 400, 500]) {
      const d = decision(t20, 7, [c(3), r(4, size), f(5), f(6)]);
      expect(d.spot).toMatchObject({ scenario: 'vs-raise-limpers', villainPosition: 'LJ', others: 1 });
      expect(matchChart(charts, d.spot!)?.chart.id).toBe('starter-mtt-7max-20-btn-vs-raise-limpers-1');
    }
    const huge = decision(t20, 7, [c(3), r(4, 800), f(5), f(6)]).spot!;
    expect(matchChart(charts, huge)).toBeNull();
    expect(uncoveredReason(charts, huge)).toMatch(/outside the charted range/);
    const shove = decision(t20, 7, [c(3), r(4, 2000), f(5), f(6)]).spot!;
    expect(shove.allInFaced).toBe(true);
    expect(matchChart(charts, shove)?.chart.id).toBe('starter-mtt-7max-20-btn-vs-raise-limpers-1-allin');
  });

  it('charts the squeeze and the cold 4-bet, with an all-in 3-bet on its own chart', () => {
    const t35 = { ...tournament, tableSize: 7, defaultStack: 3500 };
    const squeeze = decision(t35, 2, [r(3, 200), c(4), f(5), f(6), f(7), f(1)]).spot!;
    expect(squeeze).toMatchObject({ scenario: 'vs-open-callers', villainPosition: 'UTG', openTo: 200, others: 1 });
    expect(matchChart(charts, squeeze)?.chart.id).toBe('starter-mtt-7max-35-bb-vs-open-callers-1');
    const cold = decision(t35, 7, [r(3, 200), f(4), r(5, 725), f(6)]).spot!;
    expect(cold).toMatchObject({ scenario: 'vs-cold-3bet', villainPosition: 'HJ', openTo: 200, threeBetTo: 725 });
    expect(matchChart(charts, cold)?.chart.id).toBe('starter-mtt-7max-35-btn-vs-cold-3bet');
    const jammed = decision(t35, 7, [r(3, 200), f(4), r(5, 3500), f(6)]).spot!;
    expect(matchChart(charts, jammed)?.chart.id).toBe('starter-mtt-7max-35-btn-vs-cold-3bet-allin');
    expect(byId('starter-mtt-7max-35-btn-vs-cold-3bet-allin').options.map((o) => o.kind)).toEqual(['fold', 'call']);
  });

  it('uses the six-handed charts at short-handed tournament tables', () => {
    // Five-handed: button on seat 5: 1 SB, 2 BB, 3 UTG (shown as HJ in six-max terms is not needed), 4 CO, 5 BTN.
    const t20 = { ...tournament, tableSize: 5, defaultStack: 2000 };
    const d = decision(t20, 5, [c(3), f(4)]);
    expect(d.spot).toMatchObject({ scenario: 'vs-limpers', heroPosition: 'BTN', others: 1 });
    expect(matchChart(charts, d.spot!)?.chart.spot.tableSize).toBe(6);
  });

  it('copies the seven-handed blind limp lines to six-handed tables', () => {
    const copies = sixMaxBlindLimpCharts(sevenMaxTournamentCharts(now));
    expect(copies.length).toBeGreaterThan(0);
    expect(copies.every((chart: Chart) => chart.spot.tableSize === 6 && !isMultiwayLine(chart.spot.scenario) && validateChart(chart).length === 0)).toBe(true);
    const d = decision({ ...tournament, tableSize: 5, defaultStack: 2000 }, 2, [f(3), f(4), f(5), c(1)], 'check');
    expect(d.spot).toMatchObject({ scenario: 'vs-limp', heroPosition: 'BB' });
    expect(matchChart(copies, d.spot!)?.chart.id).toMatch(/6max-20-bb-vs-sb-limp/);
  });

  it('charts every tournament depth at both table sizes', () => {
    for (const tableSize of [6, 7]) {
      for (const depth of [5, 10, 15, 20, 25, 35, 50, 60, 100]) {
        expect(charts.some(({ spot }) => spot.gameType === 'tournament' && spot.tableSize === tableSize && spot.depth === depth * 100 &&
          spot.heroPosition === 'BTN' && spot.scenario === 'vs-limpers'), `${tableSize}-max ${depth} BB`).toBe(true);
      }
    }
    // At 5 BB the big blind's stack after the ante only covers a 4.5 BB raise, so it calls or folds.
    expect(byId('starter-mtt-7max-5-bb-vs-raise-limpers-2').options.map((o) => o.kind)).toEqual(['fold', 'call']);
    // A 5 BB stack has no 3-bet short of all-in, so only the all-in version of the cold 4-bet line exists.
    expect(charts.some(({ id }) => id === 'starter-mtt-7max-5-btn-vs-cold-3bet')).toBe(false);
    expect(byId('starter-mtt-7max-5-btn-vs-cold-3bet-allin').options.map((o) => o.kind)).toEqual(['fold', 'call']);
  });
});
