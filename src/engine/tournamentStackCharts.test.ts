import { describe, expect, it } from 'vitest';
import { gradeAction, matchChart, validateChart } from './charts.ts';
import { buildDrillHand, drillActionProblem } from './drill.ts';
import { preflopOrder } from './positions.ts';
import { tournamentStackCharts } from './tournamentStackCharts.ts';

const charts = tournamentStackCharts('2026-11-28T00:00:00Z');

describe('tournament stack study charts', () => {
  it('rounds to the closest available depth on either side of the midpoint', () => {
    const button = charts.find(({ id }) => id === 'starter-mtt-10-btn-open')!;
    for (const [depth, reference] of [[400, 500], [1150, 1000], [1200, 1000], [1250, 1000], [1251, 1500], [1350, 1500], [4000, 2000]]) {
      expect(matchChart(charts, { ...button.spot, depth }), `${depth / 100} BB`).toMatchObject({
        chart: { spot: { depth: reference } }, depthDifference: depth - reference,
      });
    }
  });

  it('gives all five opening positions and every position pairing at each depth a legal drill', () => {
    const positions = preflopOrder(6);
    expect(new Set(charts.map(({ id }) => id)).size).toBe(charts.length);
    for (const [depth, count] of [[500, 50], [1000, 50], [1500, 50], [2000, 56]]) {
      const group = charts.filter(({ spot }) => spot.depth === depth);
      expect(group).toHaveLength(count);
      for (const chart of group) expect(validateChart(chart), chart.id).toEqual([]);
      for (const [index, opener] of positions.slice(0, -1).entries()) {
        const opening = group.find(({ spot }) => spot.scenario === 'open' && spot.heroPosition === opener)!;
        expect(opening).toBeDefined();
        for (const defender of positions.slice(index + 1)) {
          const defense = group.filter(({ spot }) => spot.scenario === 'vs-open' && spot.villainPosition === opener && spot.heroPosition === defender);
          for (const option of opening.options.filter(({ kind }) => kind === 'raise')) {
            expect(defense.some(({ spot }) => spot.openTo === option.to), `${opening.id} vs ${defender} at ${option.to}`).toBe(true);
          }
          expect(defense.some(({ spot }) => (spot.openTo ?? 0) < depth)).toBe(true);
          for (const chart of defense) {
            for (const option of chart.options.filter(({ kind }) => kind === 'raise')) {
              const response = { ...chart.spot, heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet' as const, threeBetTo: option.to };
              expect(matchChart(group, response), `${chart.id}, response to ${option.to}`).not.toBeNull();
            }
          }
        }
      }
    }
  });

  it('charges the big-blind ante and handles short calls and shoves at 5 BB', () => {
    const callChart = charts.find(({ id }) => id === 'starter-mtt-5-bb-vs-btn-jam')!;
    const call = buildDrillHand(callChart.spot, ['Ah', 'Ad']);
    expect(call.state.dead).toBe(100);
    expect(call.legal).toMatchObject({ toCall: 300, callIsAllIn: true, canAggress: false });
    expect(gradeAction(callChart, 'AA', { kind: 'call', to: null }).supported).toBe(true);

    const defense = charts.find(({ id }) => id === 'starter-mtt-5-bb-vs-btn')!;
    const table = buildDrillHand(defense.spot, ['Ah', 'Ad']);
    expect(drillActionProblem(table, { kind: 'raise', to: 400 })).toBeNull();
    expect(drillActionProblem(table, { kind: 'raise', to: 500 })).toContain('4 BB');
    expect(matchChart(charts, { ...defense.spot, depth: 510 })).toMatchObject({ chart: { id: defense.id }, depthDifference: 10 });
  });

  it('separates 20 BB 3-bets and shoves and shows both sides of a 10 BB opening mix', () => {
    const defense = charts.find(({ id }) => id === 'starter-mtt-20-bb-vs-btn')!;
    expect(defense.options.filter(({ kind }) => kind === 'raise').map(({ to }) => to)).toEqual([550, 1900]);
    const opener = charts.find(({ id }) => id === 'starter-mtt-20-btn-vs-bb-3bet')!;
    expect(opener.options.some(({ to }) => to === 2000)).toBe(true);
    const shove = charts.find(({ id }) => id === 'starter-mtt-20-btn-vs-bb-3bet-jam')!;
    expect(shove.options.map(({ kind }) => kind)).toEqual(['fold', 'call']);
    const btn10 = charts.find(({ id }) => id === 'starter-mtt-10-btn-open')!;
    for (const to of [200, 1000]) expect(gradeAction(btn10, 'AA', { kind: 'raise', to }).chosenFrequency).toBe(50);
  });
});
