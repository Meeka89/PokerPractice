import { useState } from 'react';
import { isMultiwayLine, type Chart, type ChartSpot } from '../engine/charts.ts';
import { formatBB } from '../engine/money.ts';
import { preflopOrder } from '../engine/positions.ts';
import { chartGroupKey, groupLabel, type ChartGroup } from './ChartsPage.tsx';

const FIRST_IN = 'first-in';
const MULTIWAY = 'multiway';
const raiserKey = (spot: ChartSpot) => isMultiwayLine(spot.scenario) ? MULTIWAY : spot.villainPosition ?? FIRST_IN;
const selectionFor = (spot: ChartSpot) => ({ group: chartGroupKey(spot), hero: spot.heroPosition, raiser: raiserKey(spot) });

function matchLabel({ name, spot }: Chart) {
  const sizes = [spot.openTo, spot.threeBetTo].filter((size) => size !== null).map((size) => formatBB(size));
  return sizes.length ? `${sizes.join(' → ')} · ${name}` : name;
}

export function ChartSwitcher({ current, groups, onPick }: { current: Chart; groups: ChartGroup[]; onPick: (id: string) => boolean }) {
  const [selection, setSelection] = useState(() => selectionFor(current.spot));
  const group = groups.find(({ key }) => key === selection.group);
  const order = group ? preflopOrder(group.tableSize) : [];
  const heroes = order.filter((position) => group?.charts.some(({ chart }) => chart.spot.heroPosition === position));
  const heroCharts = group?.charts.filter(({ chart }) => chart.spot.heroPosition === selection.hero) ?? [];
  const raisers = [FIRST_IN, ...order, MULTIWAY].flatMap((position) => {
    const scenarios = new Set(heroCharts.filter(({ chart }) => raiserKey(chart.spot) === position).map(({ chart }) => chart.spot.scenario));
    if (!scenarios.size) return [];
    const label = position === FIRST_IN ? 'First in' : position === MULTIWAY ? 'Limpers or several players' : scenarios.size > 1 ? position
      : `${position} (${scenarios.has('vs-limp') ? 'limp' : scenarios.has('vs-iso') ? 'iso-raise' : scenarios.has('vs-open') ? 'open' : '3-bet'})`;
    return [{ position, label }];
  });
  const matches = heroCharts.filter(({ chart }) => raiserKey(chart.spot) === selection.raiser);

  function pick(id: string) {
    if (id && !onPick(id)) setSelection(selectionFor(current.spot));
  }

  function change(patch: Partial<typeof selection>) {
    const next = { ...selection, ...patch };
    const charts = groups.find(({ key }) => key === next.group)?.charts ?? [];
    const eligible = charts.filter(({ chart }) => chart.spot.heroPosition === next.hero);
    if (!eligible.length) next.hero = '';
    const candidates = eligible.filter(({ chart }) => raiserKey(chart.spot) === next.raiser);
    if (!candidates.length) next.raiser = '';
    if (candidates.length === 1) {
      pick(candidates[0].chart.id);
    } else {
      setSelection(next);
    }
  }

  return (
    <div className="chart-switcher" role="group" aria-label="Switch chart">
      <label>Hero position
        <select value={selection.hero} onChange={(event) => change({ hero: event.target.value })}>
          <option value="" disabled>Choose position</option>
          {heroes.map((position) => <option key={position}>{position}</option>)}
        </select>
      </label>
      <label>Raiser position
        <select value={selection.raiser} onChange={(event) => change({ raiser: event.target.value })} disabled={!raisers.length}>
          <option value="" disabled>Choose raiser</option>
          {raisers.map(({ position, label }) => <option key={position} value={position}>{label}</option>)}
        </select>
      </label>
      <label>Stack depth
        <select value={selection.group} onChange={(event) => change({ group: event.target.value })}>
          {groups.map((item) => <option key={item.key} value={item.key}>{groupLabel(item)}</option>)}
        </select>
      </label>
      {matches.length > 1 && (
        <label>Matching chart
          <select value={matches.some(({ chart }) => chart.id === current.id) ? current.id : ''} onChange={(event) => pick(event.target.value)}>
            <option value="" disabled>{selection.raiser === MULTIWAY ? 'Choose a line' : 'Choose a size'}</option>
            {matches.map(({ chart }) => <option key={chart.id} value={chart.id}>{matchLabel(chart)}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
