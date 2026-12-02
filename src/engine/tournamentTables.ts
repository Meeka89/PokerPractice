import { seatAfter } from './positions.ts';

export const TABLE_CAPACITY = 7;

export interface TournamentTable {
  number: number;
  seats: (number | null)[];
  /** Zero-based seat of the previous big blind, even if the player busted. */
  lastBigBlind: number | null;
  handsPlayed: number;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function seatTournamentField(entries: number, random: () => number): TournamentTable[] {
  const players = shuffle(Array.from({ length: entries }, (_, i) => i + 1), random);
  return Array.from({ length: Math.ceil(entries / TABLE_CAPACITY) }, (_, i) => ({
    number: i + 1,
    seats: Array.from({ length: TABLE_CAPACITY }, (_, j) => players[i * TABLE_CAPACITY + j] ?? null),
    lastBigBlind: null,
    handsPlayed: 0,
  }));
}

const occupancy = (table: TournamentTable) => table.seats.filter((seat) => seat !== null).length;

function clockwiseSeats(table: TournamentTable): number[] {
  const from = table.lastBigBlind ?? TABLE_CAPACITY - 1;
  return Array.from({ length: TABLE_CAPACITY }, (_, i) => (from + i + 1) % TABLE_CAPACITY);
}

export function tableDeal(table: TournamentTable, random: () => number): { lineup: number[]; buttonSeat: number; bigBlind: number } {
  const lineup = table.seats.filter((seat) => seat !== null);
  const occupied = clockwiseSeats(table).filter((index) => table.seats[index] !== null);
  const nextBB = table.lastBigBlind === null ? occupied[Math.floor(random() * occupied.length)] : occupied[0];
  const relativeBB = lineup.indexOf(table.seats[nextBB]!) + 1;
  const buttonSeat = seatAfter(relativeBB, lineup.length === 2 ? -1 : -2, lineup.length);
  return { lineup, buttonSeat, bigBlind: nextBB };
}

/**
 * Keep occupied seats stable. Break tables when the remaining field fits, drawing new seats for the movers,
 * then balance: while the fullest table has two or more players more than the shortest, the player due to post
 * the big blind next at the fullest table moves to the shortest table's worst position (its next big-blind seat).
 */
export function prepareTournamentTables(tables: TournamentTable[], active: Set<number>, random: () => number): TournamentTable[] {
  const open = tables.map((table) => ({ ...table, seats: table.seats.map((seat) => seat !== null && active.has(seat) ? seat : null) }))
    .filter((table) => occupancy(table) > 0);
  while (open.length > Math.ceil(active.size / TABLE_CAPACITY)) {
    const closing = [...open].sort((a, b) => occupancy(a) - occupancy(b) || b.number - a.number)[0];
    open.splice(open.indexOf(closing), 1);
    const vacancies = shuffle(open.flatMap((table) => table.seats.flatMap((seat, index) => seat === null ? [{ table, index }] : [])), random);
    const movers = shuffle(closing.seats.filter((seat) => seat !== null), random);
    movers.forEach((player, i) => { const { table, index } = vacancies[i]; table.seats[index] = player; });
  }
  for (;;) {
    const fullest = [...open].sort((a, b) => occupancy(b) - occupancy(a) || a.number - b.number)[0];
    const shortest = [...open].sort((a, b) => occupancy(a) - occupancy(b) || a.number - b.number)[0];
    if (occupancy(fullest) - occupancy(shortest) < 2) return open;
    const from = clockwiseSeats(fullest).find((index) => fullest.seats[index] !== null)!;
    const to = clockwiseSeats(shortest).find((index) => shortest.seats[index] === null)!;
    shortest.seats[to] = fullest.seats[from];
    fullest.seats[from] = null;
  }
}
