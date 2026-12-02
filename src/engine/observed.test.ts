import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { lowStakesCharts } from './lowStakesCharts.ts';
import { blindDefense, observeHand, type Stat } from './observed.ts';
import { replayHand } from './replay.ts';
import type { HandAction, SimulationStart } from './types.ts';

const fold = (seat: number): HandAction => ({ seat, type: 'fold' });
const call = (seat: number): HandAction => ({ seat, type: 'call' });
const check = (seat: number): HandAction => ({ seat, type: 'check' });
const raise = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });
const bet = (seat: number, to: number): HandAction => ({ seat, type: 'bet', to });
const foldedToButton = [fold(3), fold(4), fold(5)];
const buttonOpen = [...foldedToButton, raise(6, 250), fold(1)];

function hand(id: string, heroSeat: number, actions: HandAction[]) {
  return { ...newHand(BUILT_IN_PRESETS[0].settings, id), heroSeat, actions };
}

function practice(id: string, heroSeat: number, actions: HandAction[], firstHeroAction: number, start: SimulationStart = { kind: 'fresh' }) {
  return { ...hand(id, heroSeat, actions), origin: { kind: 'simulated' as const, start, seed: 42, firstHeroAction, opponents: [] } };
}

describe('observed action rates', () => {
  it('reports the four-hand acceptance sample with auditable denominators', () => {
    const fresh = [
      practice('three-bet', 2, [...buttonOpen, raise(2, 1100), fold(6)], 5),
      practice('call-open', 2, [...buttonOpen, call(2)], 5),
      practice('open-fold', 3, [fold(3)], 0),
      practice('checked-blind', 2, [...foldedToButton, fold(6), call(1), check(2)], 5),
    ].map((record) => observeHand(record)!);
    expect(fresh.every(({ sample }) => sample === 'fresh')).toBe(true);
    const rows = fresh.flatMap(({ opportunities }) => opportunities);
    const result = (name: Stat) => {
      const relevant = rows.filter(({ stat }) => stat === name);
      return [relevant.filter(({ counted }) => counted).length, relevant.length];
    };
    expect(result('vpip')).toEqual([2, 4]);
    expect(result('pfr')).toEqual([1, 4]);
    expect(result('threeBet')).toEqual([1, 2]);
    expect(fresh[1].opportunities.find(({ stat }) => stat === 'threeBet')).toMatchObject({ counted: false, actionIndex: 5, depth: 10000 });
  });

  it('excludes a copied open while counting an eligible response to a 3-bet', () => {
    const history = [...buttonOpen, raise(2, 1100), fold(6)];
    const copied = observeHand(practice('copy', 6, history, 6, { kind: 'hand', sourceHandId: 'real', sourceActionIndex: 6 }))!;
    expect(copied.sample).toBe('targeted');
    expect(copied.decisions.map(({ actionIndex }) => actionIndex)).toEqual([6]);
    expect(copied.opportunities.map(({ stat, counted }) => [stat, counted])).toEqual([
      ['vpip', false], ['pfr', false], ['foldToThreeBet', true],
    ]);
    const chart = observeHand(practice('chart', 6, [...history.slice(0, -1), call(6)], 6,
      { kind: 'chart', chartId: 'example', chartRevision: 1 }))!;
    expect(chart.opportunities.find(({ stat }) => stat === 'foldToThreeBet')?.counted).toBe(false);
    expect(chart.opportunities.find(({ stat }) => stat === 'pfr')?.counted).toBe(false);
  });

  it('counts a skipped flop c-bet after a postflop handoff, and excludes a flop lead by the caller', () => {
    const preflop = [...buttonOpen, call(2)];
    const targeted = observeHand(practice('flop-copy', 6, [...preflop, check(2), check(6)], 7,
      { kind: 'hand', sourceHandId: 'real', sourceActionIndex: 7 }))!;
    expect(targeted.opportunities).toMatchObject([{ stat: 'flopCBet', counted: false, actionIndex: 7 }]);
    expect(observeHand(hand('flop-lead', 6, [...preflop, bet(2, 200), call(6)]))?.opportunities.map(({ stat }) => stat))
      .toEqual(['vpip', 'pfr']);
  });

  it('keeps early action rates the same after a winning or losing runout', () => {
    const record = {
      ...hand('runout', 6, [...buttonOpen, call(2), check(2), bet(6, 200), call(2), check(2), check(6), check(2), check(6)]),
      holeCards: { 6: ['As', 'Ac'] as [string, string], 2: ['7s', '6s'] as [string, string] },
      board: ['Ad', '8s', '2s', '5d', '3c'],
    };
    const losing = { ...record, board: ['Ad', '8s', '2s', '5s', '3c'] };
    expect(replayHand(record).outcome?.net?.[6]).toBeGreaterThan(0);
    expect(replayHand(losing).outcome?.net?.[6]).toBeLessThan(0);
    expect(observeHand(record)?.opportunities).toEqual(observeHand(losing)?.opportunities);
    expect(observeHand(record)?.opportunities.at(-1)).toMatchObject({ stat: 'flopCBet', counted: true, actionIndex: 7 });
  });

  it('excludes an all-in call, an invalid response, and unfinished preflop outcomes as applicable', () => {
    const short = hand('call-off', 2, [...buttonOpen, call(2)]);
    short.seats[1].stack = 250;
    expect(observeHand(short)?.opportunities.map(({ stat }) => stat)).toEqual(['vpip', 'pfr']);
    const invalid = hand('invalid', 2, [...buttonOpen, check(2)]);
    expect(observeHand(invalid)).toBeNull();
    // A limped pot has no full preflop result if the BB's response is still open.
    const partial = hand('still-open', 6, [...foldedToButton, call(6), call(1)]);
    expect(observeHand(partial)?.opportunities).toEqual([]);
    const unknown = hand('unknown-stack', 2, [...buttonOpen, fold(2)]);
    unknown.seats[1].stack = null;
    expect(observeHand(unknown)?.opportunities.some(({ stat }) => stat === 'threeBet')).toBe(false);
  });
});

describe('big-blind fold comparison', () => {
  it('weights mixed folds by hand class and displays mixed and uncovered evidence separately', () => {
    const now = '2026-11-28T12:00:00Z';
    const chart = lowStakesCharts(now).find(({ id }) => id === 'starter-cash-bb-vs-btn')!;
    const references = [{ chart, revision: 2, savedAt: now, note: '' }];
    const strong = { ...hand('aa', 2, [...buttonOpen, fold(2)]), holeCards: { 2: ['As', 'Ad'] as [string, string] } };
    const mixed = { ...strong, id: 'mixed', seats: strong.seats.map((seat) => ({ ...seat, stack: 6000 })),
      holeCards: { 2: ['As', '4d'] as [string, string] } };
    const noStack = { ...strong, id: 'no-stack', seats: strong.seats.map((seat) => seat.seat === 2 ? { ...seat, stack: null } : seat) };
    const missingCards = { ...strong, id: 'missing', holeCards: {} };
    const decisions = [strong, mixed, noStack, missingCards].flatMap((record) => observeHand(record)?.decisions ?? []);
    const report = blindDefense(decisions, references);
    expect(report.groups).toMatchObject([{ folds: 2, chartFoldTotal: 50, reference: { revision: 2 }, reviews: [{ chartFold: 0 }, { chartFold: 50 }] }]);
    expect(report.uncovered.map(({ reason }) => reason)).toEqual([
      'Stack depth is unknown, so no chart can be matched', 'Hero cards missing or invalid',
    ]);
  });
});
