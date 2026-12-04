/**
 * Drill dealing and table construction. A drill deals the hero two cards and
 * builds an ordinary hand record for the chart's spot, so the felt table,
 * legal actions, pot, and amount to call come from the same rules engine.
 */
import { ALL_CARDS } from './cards.ts';
import type { ChartSpot, ChosenAction } from './charts.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { positionNames } from './positions.ts';
import { cardsToClass, classCombos, comboCount, type HandClass } from './range.ts';
import { formatBB } from './money.ts';
import { checkAction, replayHand, type LegalOptions, type TableState } from './replay.ts';
import type { Card, HandRecord } from './types.ts';

/** Small, fast seeded PRNG (mulberry32). Returns floats in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * Deals two hole cards. With no class filter the deal is a fair random draw
 * from 52 cards. With a filter, classes are picked in proportion to their
 * combos, then a random combo of that class.
 */
export function dealCards(seed: number, only: HandClass[] | null = null): [Card, Card] {
  const rnd = seededRandom(seed);
  if (!only || only.length === 0) {
    const i = Math.floor(rnd() * 52);
    let j = Math.floor(rnd() * 51);
    if (j >= i) j += 1;
    return [ALL_CARDS[i], ALL_CARDS[j]];
  }
  const total = only.reduce((n, c) => n + comboCount(c), 0);
  let pick = Math.floor(rnd() * total);
  for (const c of only) {
    const n = comboCount(c);
    if (pick < n) return classCombos(c)[Math.floor(rnd() * n)];
    pick -= n;
  }
  return classCombos(only[only.length - 1])[0];
}

export interface DrillTable {
  hand: HandRecord;
  heroSeat: number;
  villainSeat: number | null;
  handClass: HandClass;
  state: TableState;
  legal: LegalOptions;
}

export function drillActionProblem(table: DrillTable, action: ChosenAction): string | null {
  return checkAction(table.state, table.legal, { seat: table.heroSeat, type: action.kind, to: action.to ?? undefined }, formatBB);
}

/** Builds the spot as a hand: everyone else folds, the villain opens or 3-bets, and the hero is to act. */
// Kept local: charts.ts imports this module, so importing its helpers here would be circular.
const MULTIWAY_LINES = new Set<ChartSpot['scenario']>(['vs-limpers', 'vs-raise-limpers', 'vs-open-callers', 'vs-cold-3bet']);

/**
 * Builds a multiway line with the earliest seats acting: limpers first, then the raiser, then callers, then a 3-bettor.
 * The charts cover any opponent positions, so the drill shows one representative layout.
 */
function buildMultiwayDrill(hand: HandRecord, spot: ChartSpot, heroSeat: number, cards: [Card, Card]): DrillTable {
  const others = spot.others ?? 0;
  const script: ({ type: 'call' } | { type: 'raise'; to: number })[] =
    spot.scenario === 'vs-limpers' ? Array.from({ length: others }, () => ({ type: 'call' as const }))
    : spot.scenario === 'vs-raise-limpers' ? [...Array.from({ length: others }, () => ({ type: 'call' as const })), { type: 'raise', to: spot.openTo ?? 0 }]
    : spot.scenario === 'vs-open-callers' ? [{ type: 'raise', to: spot.openTo ?? 0 }, ...Array.from({ length: others }, () => ({ type: 'call' as const }))]
    : [{ type: 'raise', to: spot.openTo ?? 0 }, { type: 'raise', to: spot.threeBetTo ?? 0 }];
  let villainSeat: number | null = null;
  for (let guard = 0; guard < 40; guard++) {
    const rep = replayHand(hand, formatBB);
    if (!rep.ok) throw new Error(rep.issues.find((i) => i.level === 'error')?.message ?? rep.setupErrors[0]);
    const next = rep.next;
    if (!next || rep.final?.phase !== 'preflop') throw new Error('The spot ended before the hero could act preflop');
    if (next.seat === heroSeat) break;
    const step = script.shift();
    if (!step) hand.actions.push({ seat: next.seat, type: 'fold' });
    else {
      // A raise to the full stack is the all-in version of the line.
      const to = step.type === 'raise' && next.maxTo !== null ? Math.min(step.to, next.maxTo) : undefined;
      hand.actions.push(step.type === 'call' ? { seat: next.seat, type: 'call' } : { seat: next.seat, type: 'raise', to });
      if (step.type === 'raise' || villainSeat === null) villainSeat = next.seat;
    }
  }
  hand.decisionPoint = hand.actions.length;
  const rep = replayHand(hand, formatBB);
  if (!rep.ok || !rep.final || rep.next?.seat !== heroSeat || script.length) throw new Error('The spot could not reach the specified hero decision');
  return { hand, heroSeat, villainSeat, handClass: cardsToClass(cards[0], cards[1]), state: rep.final, legal: rep.next };
}

export function buildDrillHand(spot: ChartSpot, cards: [Card, Card], id = 'drill'): DrillTable {
  const preset = BUILT_IN_PRESETS.find((p) => p.settings.game.type === spot.gameType)!.settings;
  const settings = { ...structuredClone(preset), tableSize: spot.tableSize, defaultStack: spot.depth };
  const hand = newHand(settings, id);
  hand.label = 'Drill';
  const names = positionNames(hand.buttonSeat, spot.tableSize);
  const seatOf = (pos: string | null) => {
    const found = Object.entries(names).find(([, n]) => n === pos);
    return found ? Number(found[0]) : null;
  };
  const heroSeat = seatOf(spot.heroPosition);
  if (heroSeat === null) throw new Error(`${spot.heroPosition} is not at a ${spot.tableSize}-handed table`);
  const villainSeat = seatOf(spot.villainPosition);
  hand.heroSeat = heroSeat;
  hand.holeCards = { [heroSeat]: cards };
  if (MULTIWAY_LINES.has(spot.scenario)) return buildMultiwayDrill(hand, spot, heroSeat, cards);
  let heroOpened = false;
  let villainRaised = false;
  for (let guard = 0; guard < 40; guard++) {
    const rep = replayHand(hand, formatBB);
    const next = rep.next;
    if (!rep.ok) throw new Error(rep.issues.find((i) => i.level === 'error')?.message ?? rep.setupErrors[0]);
    if (!next || rep.final?.phase !== 'preflop') throw new Error('The spot ended before the hero could act preflop');
    if (next.seat === heroSeat) {
      if ((spot.scenario === 'vs-3bet' || spot.scenario === 'vs-iso') && !heroOpened) {
        hand.actions.push(spot.scenario === 'vs-iso' ? { seat: heroSeat, type: 'call' } : { seat: heroSeat, type: 'raise', to: spot.openTo ?? 0 });
        heroOpened = true;
        continue;
      }
      break;
    }
    if (next.seat === villainSeat && !villainRaised && (spot.scenario === 'vs-open' || spot.scenario === 'vs-limp' || heroOpened)) {
      const to = spot.scenario === 'vs-open' ? spot.openTo : spot.threeBetTo;
      hand.actions.push(spot.scenario === 'vs-limp' ? { seat: villainSeat, type: 'call' } : { seat: villainSeat, type: 'raise', to: to ?? 0 });
      villainRaised = true;
      continue;
    }
    hand.actions.push({ seat: next.seat, type: 'fold' });
  }
  hand.decisionPoint = hand.actions.length;
  const rep = replayHand(hand, formatBB);
  if (!rep.ok || !rep.final || rep.next?.seat !== heroSeat || (spot.scenario !== 'open' && !villainRaised)) {
    throw new Error('The spot could not reach the specified hero decision');
  }
  return { hand, heroSeat, villainSeat, handClass: cardsToClass(cards[0], cards[1]), state: rep.final, legal: rep.next };
}
