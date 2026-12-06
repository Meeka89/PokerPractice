/**
 * Study charts for multiway preflop lines: facing limpers, a raise over limpers, an open with callers, and an open
 * and a 3-bet before the hero acts. Each chart covers one hero seat and any opponent positions, at 1 or 2+ other
 * players in, so a few range templates by seat group cover every table.
 */
import { MAX_OTHERS, seatsBefore, type Chart, type ChartSpot, type MultiwayScenario } from './charts.ts';
import { makeStudyChart } from './lowStakesCharts.ts';
import { preflopOrder } from './positions.ts';
import { ALL_CLASSES, parseRange } from './range.ts';
import { UNITS_PER_BB } from './types.ts';

/** Range templates, written for 10, 20, 35 and 60 BB. */
export const MULTIWAY_TIERS = [10, 20, 35, 60] as const;
type Tier = typeof MULTIWAY_TIERS[number];
/**
 * Every tournament stack depth the library charts, and the template each uses: jam-or-fold at the shortest stacks,
 * small raises with all-ins at 15–25 BB, and deep ranges from 50 BB.
 */
export const MULTIWAY_DEPTHS: Record<number, Tier> = { 5: 10, 10: 10, 15: 20, 20: 20, 25: 20, 35: 35, 50: 60, 60: 60, 100: 60 };
/** Depths that also chart facing an all-in raise. Deeper all-ins use the nearest of these. */
const SHOVE_DEPTH = 35;
export const MULTIWAY_CASH_DEPTH = 100;

type Group = 'EP' | 'CO' | 'BTN' | 'SB' | 'BB';
const groupOf = (position: string): Group =>
  position === 'CO' || position === 'BTN' || position === 'SB' || position === 'BB' ? position : 'EP';

/**
 * The hands that raise to the chart's size, move all-in, or call (limp behind, complete, or flat). A call only fills
 * what the raise and all-in leave, so a call range can include hands that also raise part of the time.
 */
interface Plan { call?: string; raise?: string; jam?: string }

const SB_COMPLETE_WIDE = '22+, A2s+, A2o+, K2s+, K7o+, Q4s+, Q9o+, J6s+, J9o+, T6s+, T9o, 96s+, 98o, 85s+, 75s+, 64s+, 53s+, 43s';
const SB_COMPLETE_SHORT = '22+, A2s+, A2o+, K2s+, K5o+, Q2s+, Q8o+, J5s+, J8o+, T6s+, T8o+, 96s+, 98o, 85s+, 87o, 75s+, 64s+, 53s+, 43s';

/* ---------------- Facing limpers: iso-raise, limp behind, or fold (the big blind checks) ---------------- */

function limpersPlan(group: Group, tier: Tier, others: number): Plan {
  const many = others >= MAX_OTHERS;
  if (tier === 10) {
    const jam = many
      ? { EP: '66+, A9s+, AJo+, KJs+, KQo:50', CO: '66+, A9s+, AJo+, KJs+, KQo:50', BTN: '55+, A8s+, ATo+, KTs+, QJs, KQo',
        SB: '55+, A8s+, ATo+, KTs+, QJs, KQo', BB: '55+, A8s+, ATo+, KTs+, KQo' }[group]
      : { EP: '55+, A8s+, ATo+, KTs+, QJs, KQo', CO: '44+, A5s+, A9o+, K9s+, QTs+, JTs, KJo+', BTN: '33+, A2s+, A8o+, K8s+, Q9s+, J9s+, T9s, KTo+, QJo',
        SB: '33+, A2s+, A7o+, K8s+, Q9s+, J9s+, T9s, KTo+, QJo', BB: '44+, A7s+, A9o+, KTs+, QJs, KJo+' }[group];
    return { jam, call: group === 'SB' ? SB_COMPLETE_SHORT : undefined };
  }
  if (tier === 20) {
    return (many ? {
      EP: { raise: 'TT+, AQs+, AKo', jam: '77-99, AJs, ATs:50, AQo, KQs', call: '22-66:50, T9s:50, 98s:50, 87s:50, 76s:50' },
      CO: { raise: 'TT+, AQs+, AKo', jam: '77-99, AJs, ATs:50, AQo, KQs', call: '22-66:50, ATs, T9s:50, 98s:50, 87s:50, 76s:50' },
      BTN: { raise: '99+, AJs+, KQs, AQo+', jam: '66-88, A9s-ATs, AJo, KJs, QJs', call: '22-55, A6s-A8s, A2s-A5s:50, T9s, 98s, 87s, 76s, 65s:50' },
      SB: { raise: '99+, AJs+, KQs, AQo+', jam: '66-88, A8s-ATs, AJo, KJs', call: SB_COMPLETE_WIDE },
      BB: { raise: '99+, AJs+, KQs, AQo+', jam: '66-88, A9s-ATs, AJo, KJs:50' },
    } : {
      EP: { raise: '99+, AJs+, AQo+, KQs', jam: '66-88, ATs, A9s:50, AJo, KJs, QJs:50', call: '22-55:50, A9s, T9s:50, 98s:50, 87s:50' },
      CO: { raise: '88+, ATs+, KJs+, AJo+, KQo', jam: '55-77, A8s-A9s, ATo, KTs, QJs, JTs:50', call: '22-44:50, JTs, T9s, 98s:50, 87s:50, 76s:50' },
      BTN: { raise: '77+, A9s+, KTs+, QTs+, JTs, ATo+, KJo+, QJo', jam: '44-66, A2s-A8s, A8o-A9o, K9s, KTo',
        call: '22-33, Q9s, J9s, T9s, 98s, 87s, 76s, 65s, K5s-K8s:50' },
      SB: { raise: '88+, ATs+, KTs+, QJs, AJo+, KQo', jam: '55-77, A2s-A9s, A8o-ATo, K9s, KJo, QTs:50', call: SB_COMPLETE_WIDE },
      BB: { raise: '88+, ATs+, KJs+, QJs, AJo+, KQo', jam: '55-77, A2s-A9s:50, A9o-ATo, KTs, KJo:50' },
    })[group];
  }
  return (many ? {
    EP: { raise: 'TT+, AQs+, AKo, KQs:50', call: '22-99, A2s-AJs, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s, 65s:50' },
    CO: { raise: 'TT+, AQs+, AKo, KQs:50', call: '22-99, A2s-AJs, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s, 65s:50' },
    BTN: { raise: '99+, AJs+, KQs, AQo+', call: '22-88, A2s-ATs, K9s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, AJo:50, KQo:50' },
    SB: { raise: '99+, AJs+, KQs, AQo+', call: SB_COMPLETE_WIDE },
    BB: { raise: '99+, AJs+, KQs, AQo+, A5s:25' },
  } : {
    EP: { raise: '88+, ATs+, KJs+, QJs:50, AQo+, KQo:50', call: '22-77, A2s-A9s:50, KTs, QTs, QJs, JTs, T9s, 98s, 87s, 76s:50' },
    CO: { raise: '77+, A9s+, A5s, KTs+, QTs+, JTs, AJo+, KQo', call: '22-66, A2s-A4s, A6s-A8s, K9s, Q9s, J9s, T9s, 98s, 87s, 76s, 65s' },
    BTN: { raise: '66+, A7s+, A5s-A4s, K9s+, Q9s+, J9s+, T9s, ATo+, KJo+, QJo',
      call: '22-55, A2s-A3s, A6s, K5s-K8s, Q8s, J8s, T8s, 97s+, 86s+, 75s+, 64s+, 54s, A9o:50, KTo:50, QTo:50, JTo' },
    SB: { raise: '88+, ATs+, KTs+, QJs, AJo+, KQo, A5s:50', call: SB_COMPLETE_WIDE },
    BB: { raise: '88+, ATs+, KTs+, QJs, AJo+, KQo, A5s:50, 76s:25' },
  })[group];
}

/* ---------------- Facing a raise over limpers: 3-bet, call, or fold ---------------- */

type Seat = 'IP' | 'SB' | 'BB';
const seatOf = (group: Group): Seat => group === 'SB' || group === 'BB' ? group : 'IP';

/** Calling an all-in depends on the price and the players behind, not on whether the others limped or called. */
function facingAllInPlan(seat: Seat, tier: Tier, others: number): Plan {
  const many = others >= MAX_OTHERS;
  return { call: {
    10: many ? '66+, A9s+, AJo+, KQs' : seat === 'BB' ? '44+, A5s+, A9o+, KTs+, QJs, KJo+' : '55+, A7s+, ATo+, KTs+, KQo',
    20: many ? '99+, AJs+, AQo+' : seat === 'BB' ? '77+, A9s+, ATo+, KJs+, KQo' : '88+, ATs+, AJo+, KQs',
    35: many ? 'JJ+, AKs, AKo' : seat === 'BB' ? 'TT+, AJs+, AQo+' : 'TT+, AQs+, AKo',
    60: 'JJ+, AKs, AKo',
  }[tier] };
}

function raiseOverLimpersPlan(seat: Seat, tier: Tier, others: number): Plan {
  const many = others >= MAX_OTHERS;
  if (tier === 10) {
    const jam = many ? seat === 'BB' ? '66+, A8s+, ATo+, KTs+, KQo' : '77+, A9s+, AJo+, KJs+'
      : seat === 'BB' ? '55+, A7s+, A9o+, KTs+, QJs, KJo+' : '66+, A8s+, ATo+, KTs+, KQo';
    return { jam, call: seat === 'BB' ? '22-55, A2s-A7s, K8s-K9s, QTs, JTs, T9s' : undefined };
  }
  if (tier === 20) {
    return {
      jam: many ? '99+, AJs+, AQo+, KQs' : '88+, ATs+, AJo+, KQs, A5s-A4s:50',
      call: {
        IP: many ? '22-88, T9s, 98s, JTs, QJs' : '22-77, A9s:50, KJs, QJs, JTs, T9s, 98s:50',
        SB: many ? '22-88, JTs, QJs' : '22-77, KJs, QJs, JTs, T9s',
        BB: many ? '22-88, A2s-ATs, KTs+, QJs, JTs, T9s, 98s, 87s, 76s' : '22-77, A2s-A9s, K9s-KJs, QTs+, J9s+, T9s, 98s, 87s, 76s, ATo:50, KQo:50',
      }[seat],
    };
  }
  return {
    raise: tier === 35 ? many ? 'JJ+, AKs, AKo, AQs:50' : 'TT+, AQs+, AKo, A5s:50'
      : many ? 'QQ+, AKs, AKo, AQs:25, A5s:25' : 'QQ+, AKs, AKo, AQs:50, A5s:50, A4s:25',
    call: {
      IP: tier === 35 ? '22-TT, ATs-AQs, KTs+, QTs+, JTs, T9s, 98s, 87s:50, AQo:50, KQo:25'
        : '22-JJ, ATs-AQs, KTs+, QTs+, JTs, T9s, 98s, 87s, 76s:50, AQo, KQo:50',
      SB: tier === 35 ? '22-TT, ATs-AQs, KTs+, QJs, JTs, T9s, AQo:50' : '22-JJ, ATs-AQs, KJs+, QJs, JTs, T9s, AQo',
      BB: tier === 35 ? '22-TT, A2s-AQs, K9s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 76s, 65s, AJo-AQo, KQo, KJo:50'
        : '22-JJ, A2s-AQs, K9s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, ATo-AQo, KJo+, QJo:50',
    }[seat],
  };
}

/* ---------------- Facing an open and callers: squeeze, overcall, or fold ---------------- */

function openCallersPlan(seat: Seat, tier: Tier, others: number): Plan {
  const many = others >= MAX_OTHERS;
  if (tier === 10) {
    const jam = many ? seat === 'BB' ? '66+, A8s+, ATo+, KTs+, KQo' : '77+, A9s+, AJo+, KJs+, KQo:50'
      : seat === 'BB' ? '55+, A7s+, A9o+, K9s+, QTs+, JTs, KJo+' : '66+, A8s+, ATo+, KTs+, QJs, KQo';
    const bbCall = '22-66, A2s-A8s, K2s-KTs, Q6s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A2o-A9o, K9o-KJo, QTo+, JTo';
    return { jam, call: seat === 'BB' ? bbCall : undefined };
  }
  if (tier === 20) {
    return {
      jam: many ? '99+, AJs+, AQo+, KQs, 88:50' : seat === 'BB' ? '77+, A9s+, ATo+, KJs+, KQo, A5s-A2s:50' : '88+, ATs+, AJo+, KQs, A5s-A4s:50, 77:50',
      call: {
        IP: many ? '22-88, KJs, QJs, JTs, T9s, 98s, 87s, 76s' : '22-77, A9s, KJs, QJs, JTs, T9s, 98s, 87s:50',
        SB: many ? '22-88, QJs, JTs, T9s, 98s' : '22-77, KJs, QJs, JTs, T9s, 98s',
        BB: '22-88, A2s-ATs, K5s-KTs, Q8s+, J8s+, T8s+, 97s+, 86s+, 75s+, 64s+, 54s, A2o-A9o, KTo-KJo, QTo+, JTo, T9o:50',
      }[seat],
    };
  }
  return {
    raise: tier === 35 ? many ? 'QQ+, AKs, AKo, A5s:50, AQs:50' : 'JJ+, AQs+, AKo, A5s:50, A4s:50, KQs:25'
      : many ? 'QQ+, AKs, AKo, AQs:50, A5s:50' : 'QQ+, AKs, AKo, AQs:50, A5s:50, A4s:25, 76s:25',
    call: {
      IP: tier === 35 ? '22-JJ, A6s-AJs:50, AQs, KTs+, QTs+, J9s+, T9s, 98s, 87s, 76s, 65s:50, AQo:50, KQo:50'
        : '22-JJ, A2s-AQs, K9s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, AJo-AQo, KQo',
      SB: tier === 35 ? '22-JJ, ATs-AQs, KJs+, QJs, JTs, T9s, 98s:50' : '22-JJ, ATs-AQs, KJs+, QJs, JTs, T9s, 98s, 87s:50, AQo:50',
      BB: '22-JJ, A2s-AQs, K5s+, Q7s+, J7s+, T7s+, 96s+, 85s+, 75s+, 64s+, 54s, 43s:50, A8o-AQo, KTo+, QTo+, JTo, T9o:50',
    }[seat],
  };
}

/* ---------------- Facing an open and a 3-bet: 4-bet, cold call, or fold ---------------- */

function cold3BetPlan(tier: Tier, facingShove: boolean): Plan {
  if (facingShove) return { call: { 10: 'TT+, AQs+, AKo, AJs:50, 99:50', 20: 'JJ+, AKs, AKo, AQs, TT:50', 35: 'QQ+, AKs, AKo, JJ:50', 60: 'QQ+, AKs, AKo' }[tier] };
  if (tier === 10) return { jam: 'TT+, AQs+, AKo' };
  if (tier === 20) return { jam: 'JJ+, AKs, AKo, AQs:50' };
  if (tier === 35) return { jam: 'QQ+, AKs, AKo, JJ:50, A5s:25', call: 'JJ, TT:50, AQs:50' };
  return { raise: 'QQ+, AKs, AKo:50, A5s:25', call: 'JJ-TT, 99:50, AQs, AKo, KQs:50, AJs:25' };
}

/* ---------------- Sizes and chart assembly ---------------- */

interface Sizes { iso: number; faced: number; squeeze: number; open: number; threeBet: number; fourBet: number }
function sizes(game: 'cash' | 'tournament', tier: Tier, group: Group, others: number): Sizes {
  const extra = others >= MAX_OTHERS ? 1 : 0;
  const blind = group === 'SB' || group === 'BB' ? 0.5 : 0;
  if (game === 'cash') {
    return { iso: 4 + blind + extra, faced: 4.5 + extra, squeeze: 12 + 3 * extra, open: 2.5, threeBet: 9, fourBet: 22 };
  }
  return {
    iso: ({ 10: 3, 20: 3, 35: 3.5, 60: 4 }[tier]) + blind + extra,
    faced: 3.5 + extra,
    squeeze: tier === 60 ? 9 + 2 * extra : 8 + 2 * extra,
    open: 2,
    threeBet: 6.5,
    fourBet: 16,
  };
}

const NOTE = 'Multiway study approximation: one chart per seat covers any opponent positions, and raises faced match within a band around the chart size. Ranges tighten with more players in and favour suited and paired hands for limping behind or calling. Use the closest chart as a guide; position of the limpers or raiser still matters.';
const SHOVE_NOTE = 'This version faces an all-in raise, so the only choices are calling and folding.';

function plan(scenario: MultiwayScenario, group: Group, tier: Tier, others: number, facingShove: boolean): Plan {
  if (scenario === 'vs-limpers') return limpersPlan(group, tier, others);
  if (scenario === 'vs-cold-3bet') return cold3BetPlan(tier, facingShove);
  if (facingShove) return facingAllInPlan(seatOf(group), tier, others);
  return scenario === 'vs-raise-limpers' ? raiseOverLimpersPlan(seatOf(group), tier, others) : openCallersPlan(seatOf(group), tier, others);
}

/** Call weights after the raises: each hand calls only with what the raise and all-in leave of 100%. */
function callsAfter(call: string | undefined, ...raises: (string | undefined)[]): string {
  if (!call) return '';
  const read = (range: string | undefined) => {
    if (!range) return new Map<string, number>();
    const { weights, errors } = parseRange(range);
    if (errors.length) throw new Error(errors.join(', '));
    return weights;
  };
  const calls = read(call);
  const taken = raises.map(read);
  return ALL_CLASSES.flatMap((hand) => {
    const weight = Math.min(calls.get(hand) ?? 0, 100 - taken.reduce((sum, range) => sum + (range.get(hand) ?? 0), 0));
    return weight > 0 ? [`${hand}:${weight}`] : [];
  }).join(', ');
}

function multiwayChart(game: 'cash' | 'tournament', tableSize: number, depth: number, tier: Tier, scenario: MultiwayScenario,
  heroPosition: string, others: number, facingShove: boolean, now: string): Chart {
  const group = groupOf(heroPosition);
  const size = sizes(game, tier, group, others);
  const counted = scenario !== 'vs-cold-3bet';
  const faced = facingShove ? depth : scenario === 'vs-raise-limpers' ? size.faced : size.open;
  const spot: Partial<ChartSpot> & Pick<ChartSpot, 'heroPosition'> = {
    tableSize, heroPosition, scenario, villainPosition: null,
    openTo: scenario === 'vs-limpers' ? null : Math.round(faced * UNITS_PER_BB),
    threeBetTo: scenario === 'vs-cold-3bet' ? Math.round((facingShove ? depth : size.threeBet) * UNITS_PER_BB) : null,
    ...(counted ? { others } : {}),
  };
  if (scenario === 'vs-cold-3bet') spot.openTo = Math.round(size.open * UNITS_PER_BB);
  const chosen = plan(scenario, group, tier, others, facingShove);
  const { raise } = chosen;
  let { call, jam } = chosen;
  const raiseSize = { 'vs-limpers': size.iso, 'vs-raise-limpers': (size.faced * 3.3 + 1), 'vs-open-callers': size.squeeze, 'vs-cold-3bet': size.fourBet }[scenario];
  // The big blind has paid the 1 BB ante in a tournament, so its all-in is that much smaller.
  const stack = game === 'tournament' && heroPosition === 'BB' ? depth - 1 : depth;
  // When the stack only covers the raise faced, moving all-in is a call; the all-in hands call instead.
  const facedTo = ((spot.threeBetTo ?? spot.openTo) ?? 0) / UNITS_PER_BB;
  if (jam && stack <= facedTo) {
    call = [call, jam].filter(Boolean).join(', ');
    jam = undefined;
  }
  const moves = [
    { hands: callsAfter(call, raise, jam) },
    ...(raise ? [{ size: Math.min(Math.round(raiseSize * 2) / 2, stack), hands: raise }] : []),
    ...(jam ? [{ size: stack, hands: jam }] : []),
  ];
  const countKey = counted ? `-${others}` : '';
  const key = `${game === 'cash' ? '' : `${tableSize}max-${depth}-`}${heroPosition.toLowerCase()}-${scenario}${countKey}${facingShove ? '-allin' : ''}`;
  const label = { 'vs-limpers': `vs ${others >= MAX_OTHERS ? '2+ limpers' : '1 limper'}`,
    'vs-raise-limpers': `vs ${facingShove ? 'all-in' : 'raise'} over ${others >= MAX_OTHERS ? '2+ limpers' : '1 limper'}`,
    'vs-open-callers': `vs ${facingShove ? 'all-in' : 'open'} and ${others >= MAX_OTHERS ? '2+ callers' : '1 caller'}`,
    'vs-cold-3bet': `vs open and ${facingShove ? 'all-in 3-bet' : '3-bet'}` }[scenario];
  const prefix = game === 'cash' ? `${tableSize}-max cash ${depth} BB` : `${tableSize}-max ${depth} BB`;
  return makeStudyChart(game, depth, `${prefix} · ${heroPosition} ${label}`, key, spot, moves, now,
    [NOTE, facingShove ? SHOVE_NOTE : ''].filter(Boolean).join(' '));
}

function chartsForTable(game: 'cash' | 'tournament', tableSize: number, depth: number, tier: Tier, now: string): Chart[] {
  const order = preflopOrder(tableSize);
  const out: Chart[] = [];
  const shoves = game === 'tournament' && depth <= SHOVE_DEPTH;
  for (const [index, heroPosition] of order.entries()) {
    for (const scenario of ['vs-limpers', 'vs-raise-limpers', 'vs-open-callers', 'vs-cold-3bet'] as const) {
      for (const others of scenario === 'vs-cold-3bet' ? [0] : [1, MAX_OTHERS]) {
        if (index < seatsBefore(scenario, Math.max(1, others))) continue;
        // At the shortest stacks a raise that leaves chips behind can be bigger than the stack; only the all-in exists.
        const largest = Math.max(...[sizes(game, tier, groupOf(heroPosition), others)].map((size) =>
          scenario === 'vs-cold-3bet' ? size.threeBet : scenario === 'vs-raise-limpers' ? size.faced : scenario === 'vs-open-callers' ? size.open : 0));
        if (largest < depth) out.push(multiwayChart(game, tableSize, depth, tier, scenario, heroPosition, others, false, now));
        if (shoves && scenario !== 'vs-limpers') out.push(multiwayChart(game, tableSize, depth, tier, scenario, heroPosition, others, true, now));
      }
    }
  }
  return out;
}

/** Tournament charts at 6- and 7-handed tables for every charted depth, and 100 BB six-max cash charts. */
export function multiwayCharts(now: string): Chart[] {
  return [
    ...[7, 6].flatMap((tableSize) => Object.entries(MULTIWAY_DEPTHS).flatMap(([depth, tier]) =>
      chartsForTable('tournament', tableSize, Number(depth), tier, now))),
    ...chartsForTable('cash', 6, MULTIWAY_CASH_DEPTH, 60, now),
  ];
}

/**
 * Six-handed copies of the seven-handed blind-versus-blind limp lines. After a fold to the small blind the blinds
 * play the same hand, so the ranges carry over; short-handed tables use these through the six-max references.
 */
export function sixMaxBlindLimpCharts(sevenMax: Chart[]): Chart[] {
  return sevenMax.filter(({ spot }) => spot.gameType === 'tournament' && spot.tableSize === 7 && (spot.scenario === 'vs-limp' || spot.scenario === 'vs-iso'))
    .map((chart) => ({
      ...chart,
      id: chart.id.replace('7max', '6max'),
      name: chart.name.replace('7-max', '6-max'),
      spot: { ...chart.spot, tableSize: 6 },
      provenance: { ...chart.provenance, note: `${chart.provenance.note} Copied from the seven-handed blind-versus-blind line: after a fold to the small blind, the blinds play the same spot.` },
    }));
}
