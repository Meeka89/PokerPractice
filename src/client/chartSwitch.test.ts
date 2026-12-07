import { describe, expect, it } from 'vitest';
import type { Chart, ChartRevision } from '../engine/charts.ts';
import { lowStakesCharts } from '../engine/lowStakesCharts.ts';
import { multiwayCharts } from '../engine/multiwayCharts.ts';
import { sevenMaxTournamentCharts } from '../engine/sevenMaxTournamentCharts.ts';
import { tournamentStackCharts } from '../engine/tournamentStackCharts.ts';
import { groupCharts } from './chartGroups.ts';
import { closestChart, groupFor, stateOf, switchOptions, tableChoiceOf, tableOptions } from './chartSwitch.ts';

const now = '2026-12-05T00:00:00.000Z';
const charts: ChartRevision[] = [...lowStakesCharts(now), ...tournamentStackCharts(now), ...sevenMaxTournamentCharts(now), ...multiwayCharts(now)]
  .map((chart) => ({ chart, revision: 1, savedAt: now, note: '' }));
const groups = groupCharts(charts);
const chart = (id: string) => charts.find((r) => r.chart.id === id)!.chart;
const move = (from: Chart, field: Parameters<typeof closestChart>[2], patch: Partial<ReturnType<typeof stateOf>>) =>
  closestChart(groups, { ...stateOf(from), ...patch }, field)?.id;

describe('switching charts from an open chart', () => {
  const btnOpen = chart('starter-mtt-7max-20-btn-open');

  it('lists every situation the seat has charts for, from first in to the multiway lines', () => {
    const options = switchOptions(groups.find((g) => g.key === stateOf(btnOpen).group), stateOf(btnOpen));
    expect(options.scenarios).toEqual(expect.arrayContaining(['open', 'vs-open', 'vs-3bet', 'vs-limpers', 'vs-raise-limpers', 'vs-open-callers', 'vs-cold-3bet']));
    expect(options.heroes).toContain('BB');
  });

  it('moves between situations at the same seat and depth, starting from one limper or caller', () => {
    expect(move(btnOpen, 'scenario', { scenario: 'vs-limpers' })).toBe('starter-mtt-7max-20-btn-vs-limpers-1');
    expect(move(btnOpen, 'scenario', { scenario: 'vs-open-callers' })).toBe('starter-mtt-7max-20-btn-vs-open-callers-1');
    expect(move(btnOpen, 'scenario', { scenario: 'vs-cold-3bet' })).toBe('starter-mtt-7max-20-btn-vs-cold-3bet');
    const limpers = chart('starter-mtt-7max-20-btn-vs-limpers-1');
    expect(move(limpers, 'others', { others: 2 })).toBe('starter-mtt-7max-20-btn-vs-limpers-2');
    expect(stateOf(chart(move(limpers, 'scenario', { scenario: 'vs-open' })!))).toMatchObject({ scenario: 'vs-open', hero: 'BTN', allIn: false });
  });

  it('switches between a raise and an all-in, and keeps the line when the depth changes', () => {
    const raise = chart('starter-mtt-7max-20-btn-vs-raise-limpers-2');
    expect(move(raise, 'allIn', { allIn: true })).toBe('starter-mtt-7max-20-btn-vs-raise-limpers-2-allin');
    expect(move(raise, 'group', { group: 'tournament|7|3500' })).toBe('starter-mtt-7max-35-btn-vs-raise-limpers-2');
    // 60 BB has no all-in version, so the all-in chart keeps the line and count and drops the all-in.
    expect(move(chart('starter-mtt-7max-20-btn-vs-raise-limpers-2-allin'), 'group', { group: 'tournament|7|6000' }))
      .toBe('starter-mtt-7max-60-btn-vs-raise-limpers-2');
  });

  it('keeps the seat and line when the new seat has them, and falls back to its first situation when not', () => {
    const squeeze = chart('starter-mtt-7max-20-btn-vs-open-callers-1');
    expect(move(squeeze, 'hero', { hero: 'BB' })).toBe('starter-mtt-7max-20-bb-vs-open-callers-1');
    // UTG can only act first, so it lands on the opening chart.
    expect(move(squeeze, 'hero', { hero: 'UTG' })).toBe('starter-mtt-7max-20-utg-open');
  });

  it('shows the raiser only on single-raiser lines and the count only on counted lines', () => {
    const vsOpen = chart(move(btnOpen, 'scenario', { scenario: 'vs-open' })!);
    expect(stateOf(vsOpen).raiser).not.toBeNull();
    const options = switchOptions(groups.find((g) => g.key === stateOf(vsOpen).group), stateOf(vsOpen));
    expect(options.raisers).toEqual(['UTG', 'LJ', 'HJ', 'CO']);
    expect(stateOf(chart('starter-mtt-7max-20-btn-vs-cold-3bet'))).toMatchObject({ raiser: null, others: null });
  });

  it('splits the table into game, players and stack, listing only the charted depths', () => {
    const options = tableOptions(groups, { game: 'tournament', tableSize: 7, depth: 2000 });
    expect(options.games).toEqual(['cash', 'tournament']);
    expect(options.tableSizes).toEqual([6, 7]);
    expect(options.depths.map((d) => d / 100)).toEqual([5, 10, 15, 20, 25, 35, 50, 60, 100]);
    // A stack between charted depths takes the nearest (the shallower on a tie); switching game keeps the nearest table size.
    expect(groupFor(groups, { game: 'tournament', tableSize: 7, depth: 3200 })?.key).toBe('tournament|7|3500');
    expect(groupFor(groups, { game: 'tournament', tableSize: 7, depth: 3000 })?.key).toBe('tournament|7|2500');
    expect(groupFor(groups, { game: 'cash', tableSize: 7, depth: 2000 })?.key).toBe('cash|6|10000');
  });

  it('maps a seat missing at the new table size to the seat the same distance from the big blind', () => {
    const ljOpen = chart('starter-mtt-7max-20-lj-open');
    const sixMax = groupFor(groups, { ...tableChoiceOf(stateOf(ljOpen).group), tableSize: 6 })!;
    expect(closestChart(groups, { ...stateOf(ljOpen), group: sixMax.key }, 'group', 7)?.spot).toMatchObject({ tableSize: 6, heroPosition: 'UTG', scenario: 'open' });
    const squeeze = chart('starter-mtt-7max-20-btn-vs-open-callers-1');
    expect(closestChart(groups, { ...stateOf(squeeze), group: sixMax.key }, 'group', 7)?.id).toBe('starter-mtt-6max-20-btn-vs-open-callers-1');
  });
});
