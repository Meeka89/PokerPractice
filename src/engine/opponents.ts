/**
 * Simulated opponents. Each opponent type (regular, unknown, rookie) is a set
 * of inspectable assumptions. Every decision goes through one interface that
 * sees only what that opponent could see, so a different decision maker
 * (for example a language model) can be added later without other changes.
 */
import { preflopOrder } from './positions.ts';
import { evaluate, rankValue } from './evaluator.ts';
import { cardsToClass, type HandClass } from './range.ts';
import type { LegalOptions } from './replay.ts';
import { inTopPercent, postflopStrength, STRENGTHS, type Strength } from './strength.ts';
import type { ActionType, Card, HandAction, OpponentType, Street, Units } from './types.ts';

export type OpenGroup = 'early' | 'HJ' | 'CO' | 'BTN' | 'SB';
export const OPEN_GROUPS: OpenGroup[] = ['early', 'HJ', 'CO', 'BTN', 'SB'];

/** All percentages are 0–100. Preflop ranges are "the strongest X% of hands" by equity against a random hand. */
export interface ProfileAssumptions {
  /** First-in raise range by position ("early" covers UTG through LJ). */
  openPct: Record<OpenGroup, number>;
  /** Extra hands limped first in, just below the opening range. */
  limpPct: number;
  /** Hands that 3-bet when facing one raise. */
  threeBetPct: number;
  /** Hands just below the 3-bet range that call one raise. */
  callOpenPct: number;
  /** Share of its own opening range that folds to a 3-bet. */
  foldToThreeBetPct: number;
  /** Hands that 4-bet (and stack off) when facing a 3-bet or more. */
  fourBetPct: number;
  /** Baseline flop continuation-bet tendency as the preflop raiser. */
  cbetPct: number;
  /** Bets when checked to, by hand strength. */
  betPct: Record<Strength, number>;
  /** Calls or raises when facing a bet, by hand strength. */
  continuePct: Record<Strength, number>;
  /** Of the hands that continue, the share that raise. */
  raisePct: Record<Strength, number>;
  /** Postflop bet size as a percent of the pot. */
  betSizePct: number;
  /**
   * Share of preflop decisions that follow a matching study chart instead of the ranges above. Revisions saved
   * without it followed the chart every time.
   */
  studyChartPct?: number;
}

export interface OpponentProfile {
  id: OpponentType;
  formatVersion: 1;
  /** Older revisions keep their original action policy when reopened. */
  policyVersion?: 2;
  name: string;
  description: string;
  assumptions: ProfileAssumptions;
  updatedAt: string;
}

export interface ProfileRevision {
  profile: OpponentProfile;
  revision: number;
  savedAt: string;
  note: string;
}

/** Regulars play the study charts, typical players half the time, and recreational players their own looser ranges. */
export const STUDY_CHART_DEFAULTS: Record<OpponentType, number> = { regular: 100, unknown: 50, rookie: 0, maniac: 0 };

/** Share of matching preflop spots in which the profile follows the study chart. */
export const studyChartShare = (a: ProfileAssumptions) => a.studyChartPct ?? 100;

const byStrength = (monster: number, strong: number, medium: number, draw: number, weak: number): Record<Strength, number> =>
  ({ monster, strong, medium, draw, weak });

export function defaultProfiles(now: string): OpponentProfile[] {
  const make = (id: OpponentType, name: string, description: string, assumptions: ProfileAssumptions): OpponentProfile =>
    ({ id, formatVersion: 1, policyVersion: 2, name, description, assumptions, updatedAt: now });
  return [
    make('regular', 'Regular', 'A solid, balanced player: tight early, wide late, defends and bluffs in reasonable proportions.', {
      openPct: { early: 15, HJ: 19, CO: 27, BTN: 45, SB: 40 }, limpPct: 0, threeBetPct: 8, callOpenPct: 10, foldToThreeBetPct: 55, fourBetPct: 3,
      cbetPct: 65, betPct: byStrength(85, 75, 35, 50, 20), continuePct: byStrength(100, 95, 60, 55, 10), raisePct: byStrength(45, 15, 0, 10, 3), betSizePct: 60,
      studyChartPct: STUDY_CHART_DEFAULTS.regular,
    }),
    make('unknown', 'Unknown', 'A typical player from the pool, used when there is no read: a little loose, a little passive.', {
      openPct: { early: 17, HJ: 21, CO: 28, BTN: 40, SB: 35 }, limpPct: 5, threeBetPct: 6, callOpenPct: 15, foldToThreeBetPct: 50, fourBetPct: 2.5,
      cbetPct: 60, betPct: byStrength(80, 65, 30, 40, 15), continuePct: byStrength(100, 95, 65, 60, 15), raisePct: byStrength(35, 10, 0, 8, 2), betSizePct: 55,
      studyChartPct: STUDY_CHART_DEFAULTS.unknown,
    }),
    make('rookie', 'Rookie', 'A loose recreational player: limps a lot, calls too often, rarely folds a pair and rarely raises without a big hand.', {
      openPct: { early: 22, HJ: 24, CO: 28, BTN: 35, SB: 30 }, limpPct: 20, threeBetPct: 4, callOpenPct: 30, foldToThreeBetPct: 35, fourBetPct: 2,
      cbetPct: 50, betPct: byStrength(70, 60, 40, 30, 15), continuePct: byStrength(100, 98, 85, 80, 35), raisePct: byStrength(20, 5, 0, 3, 2), betSizePct: 50,
      studyChartPct: STUDY_CHART_DEFAULTS.rookie,
    }),
    make('maniac', 'Maniac', 'A loose-aggressive recreational player: raises and re-raises far too wide, stacks off light, and keeps betting without a hand.', {
      openPct: { early: 40, HJ: 45, CO: 55, BTN: 70, SB: 65 }, limpPct: 5, threeBetPct: 22, callOpenPct: 25, foldToThreeBetPct: 20, fourBetPct: 10,
      cbetPct: 85, betPct: byStrength(90, 85, 60, 75, 50), continuePct: byStrength(100, 98, 80, 75, 30), raisePct: byStrength(60, 35, 10, 30, 15), betSizePct: 80,
      studyChartPct: STUDY_CHART_DEFAULTS.maniac,
    }),
  ];
}

const pct = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;

export function profileProblems(p: OpponentProfile): string[] {
  const a = p.assumptions;
  const errors: string[] = [];
  if (!p.name?.trim()) errors.push('Give the opponent type a name');
  if (p.policyVersion !== undefined && p.policyVersion !== 2) errors.push('Unsupported opponent policy');
  const check = (label: string, v: unknown) => { if (!pct(v)) errors.push(`${label} must be a percent from 0 to 100`); };
  OPEN_GROUPS.forEach((g) => check(`Open ${g}`, a?.openPct?.[g]));
  check('Limp', a?.limpPct); check('3-bet', a?.threeBetPct); check('Call an open', a?.callOpenPct);
  check('Fold to a 3-bet', a?.foldToThreeBetPct); check('4-bet', a?.fourBetPct); check('C-bet', a?.cbetPct);
  if (a?.studyChartPct !== undefined) check('Follow the study chart', a.studyChartPct);
  STRENGTHS.forEach((s) => { check(`Bet (${s})`, a?.betPct?.[s]); check(`Continue (${s})`, a?.continuePct?.[s]); check(`Raise (${s})`, a?.raisePct?.[s]); });
  if (!(typeof a?.betSizePct === 'number' && a.betSizePct >= 10 && a.betSizePct <= 300)) errors.push('Bet size must be 10–300% of the pot');
  if (pct(a?.threeBetPct) && pct(a?.callOpenPct) && a.threeBetPct + a.callOpenPct > 100) errors.push('3-bet plus call an open cannot exceed 100%');
  return errors;
}

export function openGroup(position: string): OpenGroup | null {
  if (position === 'BTN' || position === 'BTN/SB') return 'BTN';
  if (position === 'SB' || position === 'CO' || position === 'HJ') return position;
  if (position === 'BB') return null;
  return 'early';
}

/* ---------------- The decision interface ---------------- */

export interface ViewAction {
  seat: number;
  position: string;
  street: Street;
  type: ActionType;
  to?: Units;
}

/** Everything one opponent may know when it acts. Other players' cards are never included. */
export interface OpponentView {
  seat: number;
  position: string;
  holeCards: [Card, Card];
  /** Board cards dealt so far. */
  board: Card[];
  street: Street;
  history: ViewAction[];
  legal: LegalOptions;
  potTotal: Units;
  bb: Units;
  gameType: 'cash' | 'tournament';
  tableSize: number;
  /** Chips behind for this opponent; null if unknown. */
  stack: Units | null;
  /** Public information about the pending decision. */
  playersInHand: number;
  lastToAct: boolean;
  /** Existing chips eligible to be won with a call, before adding its cost. */
  contestablePot: Units;
}

export type DecisionMaker = (view: OpponentView, random: () => number) => HandAction;

/* ---------------- Profile-based policy ---------------- */

export type PreflopSituation = 'unopened' | 'limped' | 'vs-open' | 'vs-3bet' | 'cold-3bet' | 'vs-4bet';

export function preflopSituation(history: ViewAction[], seat: number): PreflopSituation {
  const pre = history.filter((a) => a.street === 'preflop');
  const raises = pre.filter((a) => a.type === 'raise');
  const iRaised = raises.some((a) => a.seat === seat);
  if (raises.length === 0) return pre.some((a) => a.type === 'call') ? 'limped' : 'unopened';
  if (raises.length === 1) return 'vs-open';
  if (raises.length === 2) return iRaised ? 'vs-3bet' : 'cold-3bet';
  return iRaised ? 'vs-4bet' : 'cold-3bet';
}

/**
 * What the profile does preflop with a hand class, as fold/call/raise. It is
 * deterministic, so the same rule both drives play and narrows an opponent's
 * hand from the actions they already took.
 */
export function preflopChoice(a: ProfileAssumptions, situation: PreflopSituation, position: string, c: HandClass, responseScale = 1): 'fold' | 'call' | 'raise' {
  const top = (p: number) => inTopPercent(c, p * responseScale);
  const group = openGroup(position);
  switch (situation) {
    case 'unopened':
    case 'limped': {
      const open = group ? a.openPct[group] : a.openPct.early; // the BB raises limpers with an early-position range
      if (top(open)) return 'raise';
      return group && top(open + a.limpPct) ? 'call' : 'fold';
    }
    case 'vs-open':
      if (top(a.threeBetPct)) return 'raise';
      return top(a.threeBetPct + a.callOpenPct) ? 'call' : 'fold';
    case 'vs-3bet': {
      if (top(a.fourBetPct)) return 'raise';
      const open = group ? a.openPct[group] : a.openPct.early;
      return top(open * (1 - a.foldToThreeBetPct / 100)) ? 'call' : 'fold';
    }
    case 'cold-3bet':
      return top(a.fourBetPct) ? 'raise' : 'fold';
    case 'vs-4bet':
      return top(a.fourBetPct / 2) ? 'raise' : top(a.fourBetPct) ? 'call' : 'fold';
  }
}

/** Rounds a raise to 0.1 BB, keeps it legal, and moves all-in when little would be left behind. */
function sizeRaise(view: OpponentView, target: Units, contextual: boolean): Units {
  const { minTo, maxTo } = view.legal;
  if (contextual) {
    const increment = Math.max(1, Math.round(view.bb / 10));
    const to = Math.max(Math.round(target / increment) * increment, minTo ?? 0);
    return maxTo !== null && maxTo - to <= Math.min(view.bb, maxTo * 0.12) ? maxTo : to;
  }
  let to = Math.ceil(target / 10) * 10;
  if (minTo !== null) to = Math.max(to, minTo);
  if (maxTo !== null && (to >= maxTo * 0.6 || to > maxTo)) to = maxTo;
  return to;
}

function act(view: OpponentView, want: 'fold' | 'call' | 'raise', raiseTo: Units, contextual = false): HandAction {
  const { legal, seat } = view;
  if (want === 'raise' && legal.canAggress) return { seat, type: legal.aggressive, to: sizeRaise(view, raiseTo, contextual) };
  if (want !== 'fold' && legal.canCall) return { seat, type: 'call' };
  if (legal.canCheck) return { seat, type: 'check' };
  return { seat, type: 'fold' };
}

function callPrice(view: OpponentView): number {
  const toCall = view.legal.toCall;
  return toCall === 0 ? 0 : toCall / (view.contestablePot + toCall);
}

function preflopAction(a: ProfileAssumptions, view: OpponentView, contextual: boolean): HandAction {
  const { legal, history, seat, bb } = view;
  const preflop = history.filter((entry) => entry.street === 'preflop');
  const situation = preflopSituation(preflop, seat);
  const priced = contextual && situation !== 'unopened' && situation !== 'limped';
  const price = callPrice(view);
  const standardPrice = situation !== 'vs-open' ? 0.36 : view.position === 'BB' ? 0.28 : 0.40;
  const pricePenalty = Math.max(0, price - standardPrice) * 8;
  const sizePenalty = situation === 'vs-open' ? Math.max(0, legal.facing / bb - 3) * 0.14 : 0;
  const blindDiscount = view.position === 'BB' && price <= 0.24 && situation === 'vs-open' ? 1.18 : 1;
  const scale = priced ? blindDiscount / (1 + pricePenalty + sizePenalty) : 1;
  const choice = preflopChoice(a, situation, view.position, cardsToClass(...view.holeCards), scale);
  const firstRaise = preflop.findIndex((entry) => entry.type === 'raise');
  const limpers = preflop.slice(0, firstRaise < 0 ? undefined : firstRaise).filter((entry) => entry.type === 'call').length;
  const callers = firstRaise < 0 ? 0 : preflop.slice(firstRaise + 1).filter((entry) => entry.type === 'call').length;
  const iso = contextual && limpers && !view.lastToAct ? 1 : 0;
  const open = ((view.gameType === 'cash' ? 2.5 : 2) + limpers + iso) * bb;
  const threeBet = contextual ? legal.facing * (view.lastToAct ? 3 : 3.6) + callers * bb : legal.facing * 3;
  const target = situation === 'unopened' || situation === 'limped' ? open : situation === 'vs-open' ? threeBet
    : situation === 'vs-3bet' || situation === 'cold-3bet' ? legal.facing * 2.3
    : contextual ? legal.maxTo ?? legal.facing * 2.3 : Number.MAX_SAFE_INTEGER;
  return act(view, choice, target, contextual);
}

function boardPressure(board: Card[]) {
  const suits = new Map<string, number>();
  for (const card of board) suits.set(card[1], (suits.get(card[1]) ?? 0) + 1);
  const suited = Math.max(...suits.values());
  const ranks = [...new Set(board.map(rankValue))];
  if (ranks.includes(14)) ranks.push(1);
  const connected = Math.max(...ranks.map((rank) => ranks.filter((other) => other >= rank && other <= rank + 4).length));
  return { wet: suited >= 3 || (suited >= 2 && connected >= 3), dangerous: suited >= 4 || connected >= 4, suited };
}

const callSensitivity = byStrength(0, 1.7, 4.1, 4.4, 5.8);
const fieldSensitivity = byStrength(0, 0.10, 0.28, 0.22, 0.55);

function postflopPlan(a: ProfileAssumptions, view: OpponentView, strength: Strength) {
  const { history, seat, street, legal, board, holeCards } = view;
  const { wet, dangerous, suited } = boardPressure(board);
  if (dangerous && (strength === 'strong' || strength === 'monster')) {
    const made = evaluate([...holeCards, ...board]);
    // Straights on four-flush boards and sets on four-to-a-straight boards are no longer premium value.
    if (['pair', 'two-pair', 'trips'].includes(made.category) || (suited >= 4 && made.category === 'straight')) strength = 'medium';
  }
  const extraPlayers = Math.max(0, view.playersInHand - 2);
  const fieldFactor = 1 / (1 + fieldSensitivity[strength] * extraPlayers);
  if (legal.toCall > 0) {
    const price = callPrice(view);
    const sizeFactor = Math.max(0, 1 - (price - 0.25) * callSensitivity[strength]);
    const missedDraw = strength === 'draw' && (legal.callIsAllIn || (view.playersInHand === 2 && !legal.canAggress)) &&
      price > (street === 'turn' ? 0.20 : 0.36);
    const continuing = Math.min(100, a.continuePct[strength] * fieldFactor * sizeFactor * (missedDraw ? 0.30 : 1));
    const raise = continuing * a.raisePct[strength] / 100 / (1 + extraPlayers * 0.25);
    return { aggressive: raise, passive: continuing - raise, fold: 100 - continuing,
      target: legal.facing + 0.65 * (view.contestablePot + legal.toCall) };
  }

  const opener = history.findLast((action) => action.street === 'preflop' && action.type === 'raise');
  const cbet = street === 'flop' && opener?.seat === seat;
  let bet = a.betPct[strength];
  if (cbet && strength !== 'monster') {
    const initiative = !wet && view.lastToAct ? 0.55 : 0.25;
    bet += (a.cbetPct - bet) * initiative;
  }
  if (street === 'flop' && opener && !cbet && !view.lastToAct && strength !== 'monster') bet *= 0.5;
  if (street === 'turn' && strength === 'weak') bet *= 0.65;
  if (street === 'river') {
    if (strength === 'weak') bet *= 0.4;
    if (strength === 'medium') bet *= 0.65;
  }
  const aggressive = bet * fieldFactor;
  const size = street === 'flop' && cbet ? (wet ? 1 : 0.60) * (extraPlayers > 0 ? 0.80 : 1)
    : street === 'river' && strength === 'medium' ? 0.55 : street === 'river' && strength === 'monster' ? 1.35 : 1;
  return { aggressive, passive: 100 - aggressive, fold: 0, target: view.potTotal * a.betSizePct * size / 100 };
}

function postflopBetChance(a: ProfileAssumptions, view: OpponentView, strength: Strength): number {
  const preflopRaiser = [...view.history].reverse().find((h) => h.street === 'preflop' && h.type === 'raise')?.seat === view.seat;
  const firstFlopBet = view.street === 'flop' && !view.history.some((h) => h.street === 'flop' && (h.type === 'bet' || h.type === 'raise'));
  return Math.max(a.betPct[strength], preflopRaiser && firstFlopBet ? a.cbetPct : 0);
}

/** Exact action frequencies of the profile, with unavailable actions mapped to legal ones. */
export function profileActionFrequencies(profile: OpponentProfile, view: OpponentView): { action: HandAction; frequency: number }[] {
  const contextual = profile.policyVersion === 2;
  if (view.street === 'preflop') return [{ action: preflopAction(profile.assumptions, view, contextual), frequency: 100 }];
  const a = profile.assumptions;
  const strength = postflopStrength(view.holeCards, view.board);
  const choices = new Map<ActionType, { action: HandAction; frequency: number }>();
  const add = (want: 'fold' | 'call' | 'raise', frequency: number, target = 0) => {
    if (frequency <= 0) return;
    const action = act(view, want, target, contextual);
    const previous = choices.get(action.type);
    choices.set(action.type, { action, frequency: frequency + (previous?.frequency ?? 0) });
  };
  if (contextual) {
    const plan = postflopPlan(a, view, strength);
    add('fold', plan.fold);
    add('call', plan.passive);
    add('raise', plan.aggressive, plan.target);
  } else if (view.legal.toCall === 0) {
    const bet = postflopBetChance(a, view, strength);
    add('raise', bet, (view.potTotal * a.betSizePct) / 100);
    add('call', 100 - bet);
  } else {
    const continuePct = a.continuePct[strength];
    const raise = continuePct * a.raisePct[strength] / 100;
    add('fold', 100 - continuePct);
    add('call', continuePct - raise);
    add('raise', raise, view.legal.facing * 3);
  }
  return [...choices.values()];
}

export function profileDecider(profile: OpponentProfile): DecisionMaker {
  const a = profile.assumptions;
  return (view, random) => {
    const { legal } = view;
    if (view.street === 'preflop') {
      return preflopAction(a, view, profile.policyVersion === 2);
    }
    if (profile.policyVersion === 2) {
      const choices = profileActionFrequencies(profile, view);
      let roll = random() * 100;
      for (const { action, frequency } of choices) {
        roll -= frequency;
        if (roll < 0) return action;
      }
      return choices.at(-1)!.action;
    }
    const strength = postflopStrength(view.holeCards, view.board);
    if (legal.toCall === 0) {
      const betChance = postflopBetChance(a, view, strength);
      return act(view, random() * 100 < betChance ? 'raise' : 'call', (view.potTotal * a.betSizePct) / 100);
    }
    if (random() * 100 >= a.continuePct[strength]) return act(view, 'fold', 0);
    const raise = random() * 100 < a.raisePct[strength];
    return act(view, raise ? 'raise' : 'call', legal.facing * 3);
  };
}

/** Preflop range the profile opens from a position, for previews. */
export function openingRange(a: ProfileAssumptions, position: string, classes: HandClass[]): HandClass[] {
  return classes.filter((c) => preflopChoice(a, 'unopened', position, c) === 'raise');
}

export function positionsForGroup(group: OpenGroup, tableSize = 6): string[] {
  return preflopOrder(tableSize).filter((p) => openGroup(p) === group);
}
