import { expect, it } from 'vitest';
import { seededRandom } from './drill.ts';
import { defaultProfiles } from './opponents.ts';
import { bbSeat } from './positions.ts';
import { replayHand } from './replay.ts';
import { actInTournament, dealTournamentHand, eliminationTiers, MTT_DEFAULTS, newTournament, tournamentView, type Tournament, type TournamentProfiles } from './tournament.ts';
import { prepareTournamentTables, seatTournamentField, tableDeal } from './tournamentTables.ts';
import type { HandRecord } from './types.ts';

const profiles = Object.fromEntries(defaultProfiles('2026-12-02T00:00:00Z').map((profile) => [profile.id, {
  profile, revision: 1, savedAt: profile.updatedAt, note: '',
}])) as TournamentProfiles;

function finishHand(event: Tournament, settled: HandRecord | null) {
  for (let i = 0; !settled && i < 20; i++) {
    const { next } = replayHand(event.current!.sim.hand);
    settled = actInTournament(event, { seat: next!.seat, type: next!.canFold ? 'fold' : 'check' }, profiles, []);
  }
  if (!settled) throw new Error('Expected a settled hand.');
  return settled;
}

it('starts three tables, plays both unattended tables once, and resumes the same round from saved state', () => {
  const event = newTournament('field', 42, { ...MTT_DEFAULTS, levels: MTT_DEFAULTS.levels.map((level) => ({ ...level, hands: 1 })) }, profiles);
  const opening = dealTournamentHand(event, profiles, [], 90);
  expect(opening).toBeNull();
  const before = tournamentView(event, 1);
  expect(before.field?.tables.map(({ seats }) => seats.length)).toEqual([7, 7, 7]);
  expect(new Set(before.field?.tables.flatMap(({ seats }) => seats)).size).toBe(21);
  expect(before.table?.lineup).toContain(1);
  expect(Object.keys(before.table!.hand.holeCards)).toEqual([String(before.table!.hand.heroSeat)]);
  expect(before.table!.hand.settings.game).toMatchObject({ playersRemaining: 21, level: 1 });
  const copy = JSON.parse(JSON.stringify(event)) as Tournament;
  finishHand(event, opening);
  finishHand(copy, opening);
  expect(copy.field).toEqual(event.field);
  expect(copy.players).toEqual(event.players);
  expect(copy.history).toEqual(event.history);
  expect(event.field?.backgroundHands).toBe(2);
  expect(event.field?.tables.map(({ handsPlayed }) => handsPlayed)).toEqual([1, 1, 1]);
  expect(event.history[0].backgroundTables).toHaveLength(2);
  expect(event.players.some((player) => !before.table!.lineup.includes(player.seat) && player.stack !== 5000)).toBe(true);
  expect(event.players.reduce((sum, player) => sum + player.stack, 0)).toBe(105000);

  dealTournamentHand(event, profiles, [], 100);
  dealTournamentHand(copy, profiles, [], 999);
  expect(event.current?.sim.hand.holeCards).toEqual(copy.current?.sim.hand.holeCards);
  expect(event.current?.sim.fullBoard).toEqual(copy.current?.sim.fullBoard);
  expect(event.current?.sim.hand.settings.blinds.bb).toBe(80);
  expect(event.current?.tableNumber).toBe(before.table?.number);
  expect(event.current?.lineup).toEqual(before.table?.lineup);
});

it('preserves seats and balances a stranded table before breaking to a final table', () => {
  const tables = seatTournamentField(21, seededRandom(21));
  const stranded = tables[0].seats[0]!;
  const survivors = new Set([stranded, ...tables.slice(1).flatMap(({ seats }) => seats.filter((seat) => seat !== null))]);
  const active = prepareTournamentTables(tables, survivors, seededRandom(4));
  expect(active).toHaveLength(3);
  expect(active[0].seats[0]).toBe(stranded);
  expect(active.map(({ seats }) => seats.filter((seat) => seat !== null).length)).toEqual([5, 5, 5]);
  expect(active.flatMap(({ seats }) => seats.filter((seat) => seat !== null)).sort((a, b) => a - b)).toEqual([...survivors].sort((a, b) => a - b));
  const finalists = new Set([stranded, ...[...survivors].slice(1, 7)]);
  const final = prepareTournamentTables(active, finalists, seededRandom(5));
  expect(final).toHaveLength(1);
  expect(new Set(final[0].seats)).toEqual(finalists);
  expect(tables[0].seats).toHaveLength(7);
});

it('balances within one player by moving the player due the big blind to the short table\'s next big-blind seat', () => {
  const _ = null;
  const tables = [
    { number: 1, seats: [1, 2, 3, 4, 5, 6, 7], lastBigBlind: 2, handsPlayed: 4 },
    { number: 2, seats: [8, 9, 10, 11, 12, 13, 14], lastBigBlind: 6, handsPlayed: 4 },
    { number: 3, seats: [15, _, 16, _, _, _, _], lastBigBlind: 0, handsPlayed: 4 },
  ];
  const active = new Set(Array.from({ length: 16 }, (_, i) => i + 1));
  const balanced = prepareTournamentTables(tables, active, seededRandom(1));
  // Table 1 sends player 4 (next big blind after seat 3), table 2 sends player 8 (after seat 7, wrapping),
  // then table 1 sends player 5. Each arrival takes table 3's next big-blind seat after seat 1.
  expect(balanced.map(({ seats }) => seats)).toEqual([
    [1, 2, 3, _, _, 6, 7],
    [_, 9, 10, 11, 12, 13, 14],
    [15, 4, 16, 8, 5, _, _],
  ]);
  expect(tables[0].seats).toEqual([1, 2, 3, 4, 5, 6, 7]); // the saved layout is not mutated
  // Already within one player: nobody moves.
  expect(prepareTournamentTables(balanced, active, seededRandom(2)).map(({ seats }) => seats)).toEqual(balanced.map(({ seats }) => seats));
});

it('ranks eliminations at one table by starting stack and ties eliminations at different tables', () => {
  // One table: the larger starting stack finishes higher, and equal stacks tie.
  expect(eliminationTiers([{ seat: 4, stack: 100, table: 1 }, { seat: 2, stack: 300, table: 1 }, { seat: 9, stack: 100, table: 1 }]))
    .toEqual([[2], [4, 9]]);
  // Different tables: tied whatever the stacks.
  expect(eliminationTiers([{ seat: 5, stack: 900, table: 1 }, { seat: 3, stack: 50, table: 2 }])).toEqual([[3, 5]]);
  // Both: players share a tier with the same stack rank at the other table.
  expect(eliminationTiers([{ seat: 7, stack: 300, table: 1 }, { seat: 6, stack: 100, table: 1 }, { seat: 2, stack: 50, table: 3 }]))
    .toEqual([[2, 7], [6]]);
});

it('ties players eliminated at different tables in the same round and splits their prizes', () => {
  // Every place pays a different amount, so a tie changes the money.
  const payouts = Array.from({ length: 21 }, (_, i) => (21 - i) * 100);
  const levels = [100, 200, 400, 800].map((bb) => ({ bb, sb: bb / 2, ante: bb, anteType: 'bb' as const, hands: 1 }));
  let found = 0;
  for (let seed = 1; seed <= 30 && !found; seed++) {
    const event = newTournament(`tie-${seed}`, seed, { ...MTT_DEFAULTS, payouts, levels, stacks: Array<number>(21).fill(500) }, profiles);
    for (let round = 0; round < 30 && !event.players[0].finish && !found; round++) {
      let completed = dealTournamentHand(event, profiles, [], 0);
      const tableOf = new Map(event.field!.tables.flatMap(({ number, seats }) => seats.flatMap((seat) => seat === null ? [] : [[seat, number] as const])));
      const remaining = event.players.filter((player) => player.stack > 0).length;
      for (let decision = 0; !completed && decision < 20; decision++) {
        const { next } = replayHand(event.current!.sim.hand);
        completed = actInTournament(event, { seat: next!.seat, type: next!.canCheck ? 'check' : 'call' }, profiles, []);
      }
      const out = completed ? event.history.at(-1)!.eliminated : [];
      const tables = out.map((seat) => tableOf.get(seat));
      // Look for one elimination at each of two or more tables.
      if (out.length < 2 || new Set(tables).size !== out.length) continue;
      found = out.length;
      const finishes = out.map((seat) => event.players[seat - 1].finish!);
      const place = remaining - out.length + 1;
      const pool = payouts.slice(place - 1, place - 1 + out.length).reduce((sum, prize) => sum + prize, 0);
      expect(finishes.every((finish) => finish.place === place && finish.tied === out.length)).toBe(true);
      expect(finishes.reduce((sum, finish) => sum + finish.prize, 0)).toBe(pool);
      expect(Math.max(...finishes.map((f) => f.prize)) - Math.min(...finishes.map((f) => f.prize))).toBeLessThanOrEqual(1);
    }
  }
  expect(found).toBeGreaterThan(1);
});

it('advances the big blind through the vacant physical seat when a table becomes heads-up', () => {
  const table = { number: 1, seats: [null, 2, null, null, 5, null, null], lastBigBlind: 2, handsPlayed: 9 };
  const { lineup, buttonSeat, bigBlind } = tableDeal(table, seededRandom(3));
  expect(bigBlind).toBe(4);
  expect(lineup[bbSeat(buttonSeat, lineup.length) - 1]).toBe(5);
  expect(tableDeal({ ...table, lastBigBlind: bigBlind }, seededRandom(3)).bigBlind).toBe(1);
});

it('plays from three tables to a paid winner with whole chips and cents conserved', () => {
  const event = newTournament('paid-mtt', 27, {
    ...MTT_DEFAULTS, stacks: Array<number>(21).fill(500), levels: [100, 200, 400, 800, 1600, 3200, 6400].map((bb) =>
      ({ bb, sb: bb / 2, ante: bb, anteType: 'bb', hands: 1 })),
  }, profiles);
  const tableCounts = new Set<number>();
  for (let round = 0; round < 25 && !event.players[0].finish; round++) {
    let completed = dealTournamentHand(event, profiles, [], 0);
    tableCounts.add(event.field!.tables.length);
    for (let decision = 0; !completed && decision < 20; decision++) {
      const { next } = replayHand(event.current!.sim.hand);
      completed = actInTournament(event, next!.canAggress ? { seat: next!.seat, type: 'raise', to: next!.maxTo! }
        : { seat: next!.seat, type: next!.canCheck ? 'check' : 'call' }, profiles, []);
    }
    expect(completed).not.toBeNull();
    expect(event.players.reduce((total, player) => total + player.stack, 0)).toBe(10500);
  }
  expect([...tableCounts]).toEqual([3, 2, 1]);
  expect(event.players[0]).toMatchObject({ stack: 10500, finish: { place: 1, prize: 1700 } });
  expect(event.players.reduce((total, player) => total + player.finish!.prize, 0)).toBe(4200);
  expect(event.history.at(-1)?.backgroundTables).toEqual([]);
  expect(event.history.flatMap(({ eliminated }) => eliminated)).toHaveLength(20);
  expect(() => dealTournamentHand(event, profiles, [], 0)).toThrow(/while you have chips/);
});
