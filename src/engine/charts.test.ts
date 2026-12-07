import { describe, expect, it } from 'vitest';
import { chartActionAmount, gradeAction, makeOption, matchChart, mixedClasses, uncoveredReason, validateChart, type Chart } from './charts.ts';
import { preflopDecisions } from './decisions.ts';
import { buildDrillHand, dealCards } from './drill.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { lowStakesCharts } from './lowStakesCharts.ts';
import { preflopOrder } from './positions.ts';
import { ALL_CLASSES, cardsToClass, classAt, classCombos, classPosition, parseRange } from './range.ts';
import { replayHand } from './replay.ts';
import { starterCharts } from './starterCharts.ts';
import type { HandAction } from './types.ts';

const charts = starterCharts('2026-11-28T00:00:00.000Z');
const btnVsCo = charts.find((c) => c.id === 'starter-cash-btn-vs-co')!;

it.each([[3, 'BTN'], [4, 'CO'], [5, 'HJ']])('uses the six-max %s-player opening reference from %s', (tableSize, position) => {
  expect(preflopOrder(tableSize)[0]).toBe(position);
  const ranges = lowStakesCharts('2026-11-28T00:00:00.000Z');
  const opening = ranges.find(({ spot }) =>
    spot.gameType === 'tournament' && spot.tableSize === 6 && spot.depth === 2500 && spot.heroPosition === position && spot.scenario === 'open')!;
  expect(matchChart(ranges, { ...opening.spot, tableSize, depth: 2400 })).toMatchObject({
    chart: opening, depthDifference: -100,
  });
  // Short-handed cash tables use the six-max cash references the same way.
  expect(matchChart([btnVsCo], { ...btnVsCo.spot, tableSize })?.chart).toBe(btnVsCo);
});

describe('hand classes and range notation', () => {
  it('lays out the 13×13 grid', () => {
    expect(ALL_CLASSES).toHaveLength(169);
    expect(classAt(0, 0)).toBe('AA');
    expect(classAt(0, 1)).toBe('AKs');
    expect(classAt(1, 0)).toBe('AKo');
    expect(classPosition('AKo')).toEqual({ row: 1, col: 0 });
    expect(classCombos('AA')).toHaveLength(6);
    expect(classCombos('AKs')).toHaveLength(4);
    expect(classCombos('AKo')).toHaveLength(12);
    expect(cardsToClass('Kd', 'Ah')).toBe('AKo');
    expect(cardsToClass('7s', '8s')).toBe('87s');
  });

  it('parses plus, dash, both-suits, and weights', () => {
    const r = parseRange('TT+, A2s+, KTo+, 77-55, A5s-A3s, KQ, AJo:50');
    expect(r.errors).toEqual([]);
    const has = (c: string) => r.weights.get(c);
    expect(['AA', 'KK', 'QQ', 'JJ', 'TT'].every(has)).toBe(true);
    expect(has('99')).toBeUndefined();
    expect(has('A2s') && has('AKs')).toBeTruthy();
    expect([has('KQo'), has('KJo'), has('KTo'), has('K9o')]).toEqual([100, 100, 100, undefined]);
    expect([has('77'), has('66'), has('55'), has('44')]).toEqual([100, 100, 100, undefined]);
    expect([has('A5s'), has('A3s'), has('A2s')]).toEqual([100, 100, 100]);
    expect(has('KQs') && has('KQo')).toBeTruthy();
    expect(has('AJo')).toBe(50);
    expect(parseRange('ZZ, AK:150').errors).toHaveLength(2);
  });
});

describe('starter charts', () => {
  it('are all valid, labeled illustrative, and cover every class', () => {
    expect(charts.length).toBeGreaterThanOrEqual(15);
    for (const c of charts) {
      expect(validateChart(c), c.id).toEqual([]);
      expect(c.provenance.kind).toBe('starter');
      expect(c.provenance.note).toMatch(/not solver output/);
    }
  });

  it('include mixed hands in BTN vs CO', () => {
    expect(mixedClasses(btnVsCo)).toEqual(expect.arrayContaining(['TT', 'AQs', 'AJo']));
  });
});

describe('low-stakes charts', () => {
  const study = lowStakesCharts('2026-11-28T00:00:00.000Z');

  it('builds every legal position pairing in both default six-max configurations', () => {
    const positions = preflopOrder(6);
    for (const gameType of ['cash', 'tournament'] as const) {
      const depth = gameType === 'cash' ? 10000 : 2500;
      const group = study.filter((chart) => chart.spot.gameType === gameType && chart.spot.depth === depth);
      for (const [index, heroPosition] of positions.entries()) {
        expect(group.some(({ spot }) => spot.heroPosition === heroPosition && spot.scenario === 'open')).toBe(index < 5);
        for (const [other, villainPosition] of positions.entries()) {
          if (index === other) continue;
          const scenario = other < index ? 'vs-open' : 'vs-3bet';
          const candidates = group.filter(({ spot }) => spot.heroPosition === heroPosition && spot.villainPosition === villainPosition && spot.scenario === scenario);
          expect(candidates.length, `${gameType} ${heroPosition} vs ${villainPosition}`).toBeGreaterThan(0);
          if (scenario === 'vs-open') {
            for (const option of candidates[0].options.filter((item) => item.kind === 'raise')) {
              const response = { ...candidates[0].spot, heroPosition: villainPosition, villainPosition: heroPosition,
                scenario: 'vs-3bet' as const, threeBetTo: option.to };
              expect(matchChart(group, response), `${gameType} response to ${heroPosition} ${option.to}`).not.toBeNull();
            }
          }
        }
      }
    }
    for (const chart of study) expect(validateChart(chart), chart.id).toEqual([]);
  });

  it('distinguishes tournament min-raises from shoves and keeps antes and all-in depth explicit', () => {
    const bb = study.find((chart) => chart.id === 'starter-mtt-bb-vs-btn')!;
    expect(bb.frequencies.TT).toEqual({ 'raise:600': 50, 'raise:2400': 50 });
    expect(matchChart(study, bb.spot)?.chart.id).toBe(bb.id);
    expect(matchChart(study, { ...bb.spot, depth: 2400 })).toMatchObject({ chart: { id: bb.id }, depthDifference: -100 });
    expect(matchChart([bb], { ...bb.spot, depth: 2200 })).toMatchObject({ chart: { id: bb.id }, depthDifference: -300 });
    for (const depth of [2124, 2876, 5000]) expect(matchChart([bb], { ...bb.spot, depth })?.chart.id).toBe(bb.id);
    const noAnte = { ...bb.spot, blinds: { sb: 50, anteType: 'none' as const, ante: 0 } };
    expect(matchChart(study, noAnte)).toBeNull();
    expect(uncoveredReason(study, noAnte)).toContain('1 BB big-blind ante');

    const sbShove = study.find((chart) => chart.id === 'starter-mtt-10-bb-vs-sb-jam')!;
    expect(matchChart(study, sbShove.spot)?.chart.id).toBe(sbShove.id);
    const { hand, legal } = buildDrillHand(sbShove.spot, ['Ah', 'Ad']);
    expect(hand.actions.at(-1)).toMatchObject({ type: 'raise', to: 1000 });
    expect(legal.toCall).toBe(800); // BB has 8 BB left after the blind and ante.
    expect(gradeAction(sbShove, 'AA', { kind: 'call', to: null }).supported).toBe(true);
  });
});

describe('grading against a chart', () => {
  const call = { kind: 'call' as const, to: null };
  const fold = { kind: 'fold' as const, to: null };
  const threeBet = { kind: 'raise' as const, to: 800 };

  it('supports both sides of a mixed strategy', () => {
    const a = gradeAction(btnVsCo, 'AJo', call);
    const b = gradeAction(btnVsCo, 'AJo', threeBet);
    expect([a.supported, b.supported, a.mixed]).toEqual([true, true, true]);
    expect(a.options.filter((o) => o.frequency > 0).map((o) => o.label)).toEqual(['Call', '3-bet to 8 BB']);
    expect(a.explanation).toContain('mixes AJo');
  });

  it('flags a fold the chart never makes', () => {
    const g = gradeAction(btnVsCo, 'AKo', fold);
    expect(g.departure).toBe('action');
    expect(g.explanation).toContain('0%');
  });

  it('flags a raise at a size the chart does not use as a sizing departure', () => {
    const g = gradeAction(btnVsCo, 'AKo', { kind: 'raise', to: 1000 });
    expect(g.departure).toBe('sizing');
    expect(g.explanation).toContain('3-bet to 8 BB (100%)');
    expect(gradeAction(btnVsCo, '72o', { kind: 'raise', to: 1000 }).departure).toBe('action');
  });

  it('a limp the chart never makes is a departure', () => {
    const btnOpen = charts.find((c) => c.id === 'starter-cash-btn-open')!;
    expect(gradeAction(btnOpen, 'AA', call).departure).toBe('action');
    expect(gradeAction(btnOpen, 'AA', call).chosenLabel).toBe('Limp');
  });

  it('rejects a chart whose frequencies do not sum to 100', () => {
    const bad: Chart = structuredClone(btnVsCo);
    bad.frequencies.AA = { fold: 50, call: 20 };
    bad.options.push(makeOption('raise', 30000));
    const errors = validateChart(bad).join(' ');
    expect(errors).toContain('AA adds up to 70%');
    expect(errors).toContain('more than the 100 BB stack');
  });

  it('rejects custom spots and raise sizes the drill rules cannot play', () => {
    const badOpen = { ...btnVsCo, spot: { ...btnVsCo.spot, openTo: 150 } };
    expect(validateChart(badOpen).join(' ')).toContain('Minimum raise');

    const badSize = { ...btnVsCo, options: [...btnVsCo.options, makeOption('raise', 300)] };
    expect(validateChart(badSize).join(' ')).toContain('Minimum raise');

    const bb = charts.find((c) => c.id === 'starter-mtt-bb-vs-btn')!;
    const anteShove = { ...bb, options: bb.options.map((o) => o.kind === 'raise' ? makeOption('raise', 2500) : o) };
    expect(validateChart(anteShove).join(' ')).toContain('24 BB');
    expect(validateChart(bb)).toEqual([]);
    expect(gradeAction(bb, 'AA', { kind: 'raise', to: 2400 }).chosenLabel).toBe('All-in (24 BB)');
  });
});

describe('finding the chart for a spot', () => {
  const q = { gameType: 'cash' as const, tableSize: 6, heroPosition: 'BTN', scenario: 'vs-open' as const, villainPosition: 'CO', openTo: 250, threeBetTo: null };
  it('uses the nearest cash depth and preserves the requested action and positions', () => {
    expect(matchChart(charts, { ...q, depth: 9500 })?.chart.id).toBe('starter-cash-btn-vs-co');
    expect(matchChart(charts, { ...q, depth: 9500 })?.depthDifference).toBe(-500);
    expect(matchChart(charts, { ...q, depth: 6000 })).toMatchObject({ chart: { id: btnVsCo.id }, depthDifference: -4000 });
    expect(matchChart(charts, { ...q, openTo: 300, depth: 10000 })).toBeNull();
    expect(uncoveredReason(charts, { ...q, openTo: 300, depth: 10000 })).toContain('open to 2.5 BB');
    expect(uncoveredReason(charts, { ...q, heroPosition: 'HJ', villainPosition: 'UTG', depth: 10000 })).toBe('No chart exists for these positions');
  });

  it('rounds cash shove charts and sizes the shove at the actual effective stack', () => {
    const option = makeOption('raise', 10000);
    const chart = { ...btnVsCo, options: [makeOption('fold'), makeOption('call'), option] };
    const match = matchChart([chart], { ...q, depth: 6000 });
    expect(match).toMatchObject({ chart, depthDifference: -4000 });
    expect(chartActionAmount(option, chart.spot, 6000, 100, match?.depthDifference ?? 0)).toBe(6000);
    const defense = { ...btnVsCo, spot: { ...btnVsCo.spot, openTo: 10000 } };
    expect(matchChart([defense], { ...q, depth: 6000, openTo: 6000, allInFaced: true })?.chart).toBe(defense);
    expect(matchChart([defense], { ...q, depth: 15000, openTo: 10000, allInFaced: false })).toBeNull();
  });
});

describe('observed preflop decisions from logged hands', () => {
  const cash = BUILT_IN_PRESETS[0].settings;
  const f = (seat: number): HandAction => ({ seat, type: 'fold' });
  const r = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });
  const c = (seat: number): HandAction => ({ seat, type: 'call' });

  it('does not classify invalid or duplicate hero cards as a starting hand', () => {
    for (const pair of [['Zs', 'Jd'], ['Ah', 'Ah']] as [string, string][]) {
      const h = newHand(cash, 'draft');
      h.heroSeat = 3;
      h.actions = [f(3)];
      h.holeCards = { 3: pair };
      expect(preflopDecisions(h)).toMatchObject([{ handClass: null, action: { kind: 'fold' } }]);
    }
  });

  it('classifies opening, facing an open, and facing a 3-bet', () => {
    // 6-max, button seat 6: 1 SB, 2 BB, 3 UTG, 4 HJ, 5 CO, 6 BTN
    const h = { ...newHand(cash, 'h'), heroSeat: 6, holeCards: { 6: ['Ah', 'Jd'] as [string, string] }, actions: [f(3), f(4), r(5, 250), c(6)] };
    const [d] = preflopDecisions(h);
    expect(d.handClass).toBe('AJo');
    expect(d.spot).toMatchObject({ scenario: 'vs-open', heroPosition: 'BTN', villainPosition: 'CO', openTo: 250, depth: 10000 });
    expect(d.action).toEqual({ kind: 'call', to: null });
    expect(matchChart(charts, d.spot!)?.chart.id).toBe('starter-cash-btn-vs-co');

    const h2 = { ...newHand(cash, 'h2'), heroSeat: 5, actions: [f(3), f(4), r(5, 250), r(6, 800), f(1), f(2), f(5)] };
    const ds = preflopDecisions(h2);
    expect(ds.map((x) => x.spot?.scenario)).toEqual(['open', 'vs-3bet']);
    expect(ds[1].spot).toMatchObject({ villainPosition: 'BTN', openTo: 250, threeBetTo: 800 });
    expect(ds[1].handClass).toBeNull();
  });

  it('classifies multiway and limped pots as their own lines, and leaves 4-bet pots uncovered', () => {
    const h = { ...newHand(cash, 'h'), heroSeat: 6, actions: [f(3), r(4, 250), c(5), f(6)] };
    expect(preflopDecisions(h)[0]).toMatchObject({ spot: { scenario: 'vs-open-callers', villainPosition: 'HJ', openTo: 250, others: 1 },
      situation: 'BTN vs HJ open to 2.5 BB and 1 caller' });
    const limp = { ...newHand(cash, 'h'), heroSeat: 6, actions: [c(3), f(4), f(5), f(6)] };
    expect(preflopDecisions(limp)[0]).toMatchObject({ spot: { scenario: 'vs-limpers', villainPosition: null, others: 1 }, situation: 'BTN vs 1 limper' });
    const fourBet = { ...newHand(cash, 'h'), heroSeat: 6, actions: [r(3, 250), r(4, 800), r(5, 2000), f(6)] };
    expect(preflopDecisions(fourBet)[0]).toMatchObject({ spot: null, situation: 'BTN: Facing a 4-bet or more before acting' });
  });

  it('uses the smaller of hero and villain stacks as depth', () => {
    const h = { ...newHand(cash, 'h'), heroSeat: 6, actions: [f(3), f(4), r(5, 250), f(6)] };
    h.seats[4].stack = 6000;
    expect(preflopDecisions(h)[0].depth).toBe(6000);
    h.seats[4].stack = null;
    expect(preflopDecisions(h)[0].depth).toBeNull();
  });
});

describe('drill dealing and spot tables', () => {
  it('deals reproducibly from a seed, and only from filtered classes when asked', () => {
    expect(dealCards(42)).toEqual(dealCards(42));
    const [a, b] = dealCards(7);
    expect(a).not.toBe(b);
    for (let s = 0; s < 50; s++) {
      const [x, y] = dealCards(s, ['AJo', 'TT']);
      expect(['AJo', 'TT']).toContain(cardsToClass(x, y));
    }
  });

  it('builds BTN vs CO: pot 3.9 BB, 2.5 BB to call, hero to act', () => {
    const t = buildDrillHand(btnVsCo.spot, ['Ah', 'Jd']);
    const rep = replayHand(t.hand);
    expect(rep.next?.seat).toBe(t.heroSeat);
    expect(rep.next?.toCall).toBe(250);
    expect(rep.frames.at(-1)?.potTotal).toBe(390);
    expect(t.handClass).toBe('AJo');
  });

  it('builds a 3-bet spot and a tournament spot with the BB ante', () => {
    const co = charts.find((c) => c.id === 'starter-cash-co-vs-btn-3bet')!;
    const rep = replayHand(buildDrillHand(co.spot, ['Qs', 'Qd']).hand);
    expect(rep.next?.toCall).toBe(550);
    const bb = charts.find((c) => c.id === 'starter-mtt-bb-vs-btn')!;
    const rep2 = replayHand(buildDrillHand(bb.spot, ['9s', '8s']).hand);
    expect(rep2.frames.at(-1)?.potTotal).toBe(50 + 100 + 100 + 200);
    expect(rep2.next?.toCall).toBe(100);
  });

  it('every starter spot can be built', () => {
    for (const c of charts) expect(() => buildDrillHand(c.spot, ['2c', '7d']), c.id).not.toThrow();
  });
});
