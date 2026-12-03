import { seatAfter } from './positions.ts';
import type { VacantPositions } from './types.ts';

export const TABLE_CAPACITY = 7;

export interface TournamentTable {
  number: number;
  seats: (number | null)[];
  /** Zero-based seat of the previous big blind, even if the player busted. */
  lastBigBlind: number | null;
  /** Zero-based position of the previous small blind, even if it was vacant. */
  lastSmallBlind?: number;
  /** New arrivals seated between the button and small blind who miss this deal. */
  waiting?: number[];
  handsPlayed: number;
}

export interface TournamentMove {
  player: number;
  fromTable: number;
  fromSeat: number;
  toTable: number;
  toSeat: number;
  reason: 'break' | 'balance';
}

interface TableDeal {
  lineup: number[];
  buttonSeat: number;
  bigBlind: number;
  smallBlind: number;
  vacantPositions?: VacantPositions;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function seatTournamentField(entries: number, random: () => number, absent?: number): TournamentTable[] {
  const players = shuffle(Array.from({ length: entries }, (_, i) => i + 1).filter((player) => player !== absent), random);
  return Array.from({ length: Math.ceil(players.length / TABLE_CAPACITY) }, (_, i) => ({
    number: i + 1,
    seats: Array.from({ length: TABLE_CAPACITY }, (_, j) => players[i * TABLE_CAPACITY + j] ?? null),
    lastBigBlind: null,
    handsPlayed: 0,
  }));
}

const occupancy = (table: TournamentTable) => table.seats.filter((seat) => seat !== null).length;

function clockwiseSeats(from: number): number[] {
  return Array.from({ length: TABLE_CAPACITY }, (_, i) => (from + i + 1) % TABLE_CAPACITY);
}

function previousOccupied(table: TournamentTable, from: number): number {
  return clockwiseSeats(from).slice(0, -1).findLast((index) => table.seats[index] !== null) ?? from;
}

export function tableDeal(table: TournamentTable, random: () => number, legacyRound = false): TableDeal {
  if (table.waiting?.length) {
    const waiting = new Set(table.waiting);
    table = { ...table, seats: table.seats.map((player) => player !== null && waiting.has(player) ? null : player) };
  }
  const lineup = table.seats.filter((seat) => seat !== null);
  const occupied = clockwiseSeats(table.lastBigBlind ?? TABLE_CAPACITY - 1).filter((index) => table.seats[index] !== null);
  const bigBlind = table.lastBigBlind === null ? occupied[Math.floor(random() * occupied.length)] : occupied[0];
  if (legacyRound || table.lastBigBlind === null || lineup.length === 2) {
    const bb = lineup.indexOf(table.seats[bigBlind]!) + 1;
    const buttonSeat = seatAfter(bb, lineup.length === 2 ? -1 : -2, lineup.length);
    return { lineup, buttonSeat, bigBlind, smallBlind: previousOccupied(table, bigBlind) };
  }

  // The previous BB becomes the SB, even when its seat is now empty. The previous SB becomes the button.
  const smallBlind = table.lastBigBlind;
  const priorSB = table.lastSmallBlind ?? previousOccupied(table, smallBlind);
  const afterSB = clockwiseSeats(priorSB);
  const between = afterSB.slice(0, afterSB.indexOf(smallBlind));
  // If a player took a seat in this gap, advance the button so they can be dealt in without skipping a blind.
  const button = between.some((seat) => table.seats[seat] !== null) ? between.at(-1)! : priorSB;
  const deadButton = table.seats[button] === null;
  const deadSmallBlind = table.seats[smallBlind] === null;
  const anchor = deadButton ? previousOccupied(table, button) : button;
  const buttonSeat = lineup.indexOf(table.seats[anchor]!) + 1;
  return { lineup, buttonSeat, bigBlind, smallBlind,
    ...(deadButton || deadSmallBlind ? { vacantPositions: { deadButton, deadSmallBlind } } : {}),
  };
}

/**
 * Maps each seat of a dealt hand, which numbers only the players dealt in, to its physical table seat (1–7).
 * Returns null when any player in the lineup no longer sits at the table, such as after a later move or break.
 */
export function physicalSeatNumbers(seats: (number | null)[], lineup: number[]): Record<number, number> | null {
  const physical = lineup.map((player) => seats.indexOf(player) + 1);
  return physical.every((seat) => seat > 0) ? Object.fromEntries(physical.map((seat, i) => [i + 1, seat])) : null;
}

function blockedEntrySeats(table: TournamentTable): number[] {
  const { lastSmallBlind, lastBigBlind } = table;
  if (lastSmallBlind === undefined || lastBigBlind === null || lastSmallBlind === lastBigBlind) return [];
  const afterSmall = clockwiseSeats(lastSmallBlind);
  return afterSmall.slice(0, afterSmall.indexOf(lastBigBlind));
}

/**
 * Keep occupied seats stable. Break tables when the remaining field fits, drawing new seats for the movers,
 * then balance: while the fullest table has two or more players more than the shortest, the player due to post
 * the big blind next at the fullest table moves to the shortest table's first eligible seat in blind order.
 */
export function prepareTournamentTables(tables: TournamentTable[], active: Set<number>, random: () => number) {
  const moves: TournamentMove[] = [];
  const open: TournamentTable[] = tables.map(({ waiting: _, ...table }) => ({
    ...table,
    ...(table.lastBigBlind !== null ? { lastSmallBlind: table.lastSmallBlind ?? previousOccupied(table, table.lastBigBlind) } : {}),
    seats: table.seats.map((seat) => seat !== null && active.has(seat) ? seat : null),
  }))
    .filter((table) => occupancy(table) > 0);
  const seated = new Set(open.flatMap((table) => table.seats));
  const entrants = new Set([...active].filter((player) => !seated.has(player)));
  const target = Math.ceil(active.size / TABLE_CAPACITY);
  if (entrants.size) {
    const numbers = new Set(open.map(({ number }) => number));
    for (let number = 1; open.length < target; number++) {
      if (!numbers.has(number)) open.push({ number, seats: Array<null>(TABLE_CAPACITY).fill(null), lastBigBlind: null, handsPlayed: 0 });
    }
    for (const player of entrants) {
      const vacancies = open.flatMap((table) => {
        const blocked = blockedEntrySeats(table);
        return table.seats.flatMap((seat, index) => seat === null ? [{ table, index, blocked: Number(blocked.includes(index)) }] : []);
      });
      const ranked = shuffle(vacancies, random).sort((a, b) => a.blocked - b.blocked || occupancy(a.table) - occupancy(b.table));
      const { table, index } = ranked[0];
      table.seats[index] = player;
    }
  }
  const move = (source: TournamentTable, from: number, target: TournamentTable, to: number, reason: TournamentMove['reason']) => {
    const player = source.seats[from]!;
    target.seats[to] = player;
    source.seats[from] = null;
    moves.push({ player, fromTable: source.number, fromSeat: from + 1, toTable: target.number, toSeat: to + 1, reason });
  };
  while (open.length > target) {
    const closing = [...open].sort((a, b) => occupancy(a) - occupancy(b) || b.number - a.number)[0];
    open.splice(open.indexOf(closing), 1);
    const vacancies = shuffle(open.flatMap((table) => table.seats.flatMap((seat, index) => seat === null ? [{ table, index }] : [])), random);
    const movers = shuffle(closing.seats.flatMap((player, seat) => player === null ? [] : [seat]), random);
    movers.forEach((from, i) => { const { table, index } = vacancies[i]; move(closing, from, table, index, 'break'); });
  }
  for (;;) {
    const fullest = [...open].sort((a, b) => occupancy(b) - occupancy(a) || a.number - b.number)[0];
    const shortest = [...open].sort((a, b) => occupancy(a) - occupancy(b) || a.number - b.number)[0];
    if (!fullest || occupancy(fullest) - occupancy(shortest) < 2) break;
    const from = tableDeal(fullest, () => 0).bigBlind;
    // The old big-blind seat is reserved for the small blind, even if that seat is empty.
    const to = clockwiseSeats(shortest.lastBigBlind ?? TABLE_CAPACITY - 1)
      .find((index) => shortest.seats[index] === null && index !== shortest.lastBigBlind);
    if (to === undefined) throw new Error('No eligible seat for a tournament table move.');
    move(fullest, from, shortest, to, 'balance');
  }
  if (entrants.size) {
    for (const table of open) {
      const waiting = blockedEntrySeats(table).flatMap((i) => {
        const player = table.seats[i];
        return player !== null && entrants.has(player) ? [player] : [];
      });
      if (waiting.length) table.waiting = waiting;
    }
  }
  return { tables: open, moves };
}
