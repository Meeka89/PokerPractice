import { MAX_OTHERS, scenarioLabel, type Chart, type Scenario } from '../engine/charts.ts';
import { formatBB } from '../engine/money.ts';
import { closestChart, groupFor, raiserLabel, stateOf, switchOptions, tableChoiceOf, type SwitchField, type SwitchState, type TableChoice } from './chartSwitch.ts';
import type { ChartGroup } from './chartGroups.ts';
import { TablePicker } from './TablePicker.tsx';

function sizeLabel({ spot, name }: Chart) {
  const sizes = [spot.openTo, spot.threeBetTo].filter((size) => size !== null).map((size) => formatBB(size));
  return sizes.length ? `${sizes.join(' → ')} · ${name}` : name;
}

const situationLabel = (scenario: Scenario) => scenario === 'open' ? 'First in' : scenarioLabel(scenario);

/**
 * Switches to another chart without leaving the chart page. Each field lists only what the current choices cover,
 * and every change opens the closest chart that keeps the rest of the selection.
 */
export function ChartSwitcher({ current, groups, onPick }: { current: Chart; groups: ChartGroup[]; onPick: (id: string) => boolean }) {
  const state = stateOf(current);
  const group = groups.find(({ key }) => key === state.group);
  const options = switchOptions(group, state);

  function change(field: SwitchField, patch: Partial<SwitchState>) {
    const chart = closestChart(groups, { ...state, ...patch }, field);
    if (chart && chart.id !== current.id) onPick(chart.id);
  }

  function changeTable(choice: TableChoice) {
    const target = groupFor(groups, choice);
    if (!target) return;
    // A seat missing at the new table size maps to the seat the same distance from the big blind.
    const chart = closestChart(groups, { ...state, group: target.key }, 'group', tableChoiceOf(state.group).tableSize);
    if (chart && chart.id !== current.id) onPick(chart.id);
  }

  return (
    <div className="chart-switcher" role="group" aria-label="Switch chart">
      <label>Hero position
        <select value={state.hero} onChange={(event) => change('hero', { hero: event.target.value })}>
          {options.heroes.map((position) => <option key={position}>{position}</option>)}
        </select>
      </label>
      <label>Situation
        <select value={state.scenario} onChange={(event) => change('scenario', { scenario: event.target.value as Scenario })}>
          {options.scenarios.map((scenario) => <option key={scenario} value={scenario}>{situationLabel(scenario)}</option>)}
        </select>
      </label>
      {state.raiser !== null && (
        <label>{raiserLabel(state.scenario)}
          <select value={state.raiser} onChange={(event) => change('raiser', { raiser: event.target.value })}>
            {options.raisers.map((position) => <option key={position}>{position}</option>)}
          </select>
        </label>
      )}
      {state.others !== null && (
        <label>{state.scenario === 'vs-open-callers' ? 'Callers' : 'Limpers'}
          <select value={state.others} onChange={(event) => change('others', { others: Number(event.target.value) })}>
            {options.others.map((count) => <option key={count} value={count}>{count >= MAX_OTHERS ? `${MAX_OTHERS}+` : count}</option>)}
          </select>
        </label>
      )}
      {options.allIn.length > 1 && (
        <label>Raise faced
          <select value={String(state.allIn)} onChange={(event) => change('allIn', { allIn: event.target.value === 'true' })}>
            <option value="false">Raise</option>
            <option value="true">All-in</option>
          </select>
        </label>
      )}
      <TablePicker groups={groups} value={tableChoiceOf(state.group)} onChange={changeTable} />
      {options.sizes.length > 1 && (
        <label>Sizes
          <select value={current.id} onChange={(event) => onPick(event.target.value)}>
            {options.sizes.map((chart) => <option key={chart.id} value={chart.id}>{sizeLabel(chart)}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
