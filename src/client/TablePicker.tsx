import { formatBB } from '../engine/money.ts';
import { groupFor, tableOptions, type TableChoice } from './chartSwitch.ts';
import type { ChartGroup } from './chartGroups.ts';

/**
 * Game, players and stack depth as three short lists instead of one combined list. Each list shows only what the
 * charts cover for the choices before it, and a change keeps the nearest depth.
 */
export function TablePicker({ groups, value, onChange }: { groups: ChartGroup[]; value: TableChoice; onChange: (choice: TableChoice) => void }) {
  const options = tableOptions(groups, value);
  const pick = (want: TableChoice) => {
    const group = groupFor(groups, want);
    if (group) onChange({ game: group.gameType, tableSize: group.tableSize, depth: group.depth });
  };
  return <>
    <label>Game
      <select value={value.game} onChange={(event) => pick({ ...value, game: event.target.value as TableChoice['game'] })}>
        {options.games.map((game) => <option key={game} value={game}>{game === 'cash' ? 'Cash' : 'Tournament'}</option>)}
      </select>
    </label>
    <label>Players
      <select value={value.tableSize} onChange={(event) => pick({ ...value, tableSize: Number(event.target.value) })}>
        {options.tableSizes.map((size) => <option key={size} value={size}>{size}-max</option>)}
      </select>
    </label>
    <label>Stack
      <select value={value.depth} onChange={(event) => pick({ ...value, depth: Number(event.target.value) })}>
        {options.depths.map((depth) => <option key={depth} value={depth}>{formatBB(depth)}</option>)}
      </select>
    </label>
  </>;
}
