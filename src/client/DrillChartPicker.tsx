import { useEffect, useMemo, useState } from 'react';
import { scenarioLabel, spotLabel, type ChartRevision, type Scenario } from '../engine/charts.ts';
import { navigate } from './App.tsx';
import { groupCharts, groupLabel } from './chartGroups.ts';
import { ProvenanceBadge } from './ChartsPage.tsx';
import {
  ALL, defaultDrillFilter, DRILLED, startingGroup, filterChoices, filterDrillCharts, PAGE_SIZE, type DrillChartFilter, type DrillChartRow, type DrillSort,
} from './drillChartFilter.ts';

const FILTER_KEY = 'poker-practice.drill-chart-filter';

function savedFilter(): DrillChartFilter | null {
  try {
    return JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? 'null') as DrillChartFilter | null;
  } catch {
    return null;
  }
}

/** Chooses a chart to drill from a large library: filter by group, situation and seat, then sort. */
export function DrillChartPicker({ charts, counts }: { charts: ChartRevision[]; counts: Map<string, { played: number; departures: number }> }) {
  const rows = useMemo<DrillChartRow[]>(() => charts.map((revision) => ({
    revision, played: counts.get(revision.chart.id)?.played ?? 0, departures: counts.get(revision.chart.id)?.departures ?? 0,
  })), [charts, counts]);
  const groups = useMemo(() => groupCharts(charts), [charts]);
  const drilledCount = rows.filter((r) => r.played > 0).length;
  const [filter, setFilter] = useState<DrillChartFilter>(() => {
    const saved = savedFilter();
    const valid = saved && (saved.group === ALL || saved.group === DRILLED || groups.some((g) => g.key === saved.group));
    return valid ? saved : defaultDrillFilter(rows, startingGroup(groups));
  });
  const [shown, setShown] = useState(PAGE_SIZE);

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify(filter));
    } catch {
      // Remembering the filter is a convenience only.
    }
  }, [filter]);

  const choices = useMemo(() => filterChoices(rows, filter.group), [rows, filter.group]);
  const results = useMemo(() => filterDrillCharts(rows, filter), [rows, filter]);
  const update = (patch: Partial<DrillChartFilter>) => {
    setFilter((f) => {
      const next = { ...f, ...patch };
      // A new group may not contain the chosen situation or seat.
      if (patch.group !== undefined) {
        const { scenarios, heroes } = filterChoices(rows, next.group);
        if (next.scenario !== 'all' && !scenarios.includes(next.scenario)) next.scenario = 'all';
        if (next.hero !== 'all' && !heroes.includes(next.hero)) next.hero = 'all';
      }
      return next;
    });
    setShown(PAGE_SIZE);
  };
  const filtered = filter.scenario !== 'all' || filter.hero !== 'all' || filter.search.trim() !== '';

  return (
    <section className="panel">
      <h2>Start a drill</h2>
      <div className="form-grid drill-chart-filters">
        <label>Charts
          <select value={filter.group} onChange={(e) => update({ group: e.target.value })}>
            <option value={DRILLED} disabled={drilledCount === 0}>Charts you've drilled ({drilledCount})</option>
            {groups.map((g) => <option key={g.key} value={g.key}>{groupLabel(g)} ({g.charts.length})</option>)}
            <option value={ALL}>All charts ({charts.length})</option>
          </select>
        </label>
        <label>Situation
          <select value={filter.scenario} onChange={(e) => update({ scenario: e.target.value as Scenario | 'all' })}>
            <option value="all">Any</option>
            {choices.scenarios.map((s) => <option key={s} value={s}>{scenarioLabel(s)}</option>)}
          </select>
        </label>
        <label>Your position
          <select value={filter.hero} onChange={(e) => update({ hero: e.target.value })}>
            <option value="all">Any</option>
            {choices.heroes.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>Search
          <input type="search" value={filter.search} placeholder="e.g. BTN vs CO" onChange={(e) => update({ search: e.target.value })} />
        </label>
        <label>Sort by
          <select value={filter.sort} onChange={(e) => update({ sort: e.target.value as DrillSort })}>
            <option value="departures">Most departures</option>
            <option value="played">Most hands played</option>
            <option value="table">Table order</option>
          </select>
        </label>
      </div>
      <div className="row wrap">
        <span className="muted small" role="status">
          {results.length === 0 ? 'No charts match.' : `Showing ${Math.min(shown, results.length)} of ${results.length} matching charts.`}{' '}
          Hands played and departures include every revision of a chart.
        </span>
        {filtered && <button type="button" className="quick" onClick={() => update({ scenario: 'all', hero: 'all', search: '' })}>Clear filters</button>}
      </div>
      {results.length > 0 && (
        <table className="library">
          <thead><tr><th>Chart</th><th>Spot</th><th>Source</th><th>Hands played</th><th>Departures</th><th /></tr></thead>
          <tbody>
            {results.slice(0, shown).map(({ revision: r, played, departures }) => (
              <tr key={r.chart.id}>
                <td><a href={`#/charts/${r.chart.id}`}>{r.chart.name}</a> <span className="muted">rev {r.revision}</span></td>
                <td>{spotLabel(r.chart.spot)}</td>
                <td><ProvenanceBadge kind={r.chart.provenance.kind} /></td>
                <td>{played}</td>
                <td>{departures}</td>
                <td className="row-buttons">
                  <button type="button" onClick={() => navigate(`/drill/${r.chart.id}`)}>Drill</button>
                  <button type="button" onClick={() => navigate(`/drill/${r.chart.id}?mode=mixed`)}>Mixed hands</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {results.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, results.length - shown)} more</button>
      )}
    </section>
  );
}
