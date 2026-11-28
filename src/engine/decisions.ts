/**
 * Extracts the hero's preflop decisions from logged hands as observed-play
 * evidence. Each decision is classified into a chart spot (open, facing an
 * open, facing a 3-bet) or marked uncovered with the reason.
 */
import type { ChosenAction, Scenario, SpotQuery } from './charts.ts';
import { isCard } from './cards.ts';
import { cardsToClass, type HandClass } from './range.ts';
import { replayHand, type Replay } from './replay.ts';
import type { HandAction, HandRecord, HandOrigin, Units } from './types.ts';

export interface PreflopDecision {
  handId: string;
  handLabel: string;
  playedAt: string | null;
  origin: HandOrigin['kind'];
  actionIndex: number;
  isDecisionPoint: boolean;
  gameType: 'cash' | 'tournament';
  tableSize: number;
  heroPosition: string;
  /** Null when the hero's cards were not recorded. */
  handClass: HandClass | null;
  /** The chart key this decision belongs to, or null when it isn't a charted situation. */
  spot: SpotQuery | null;
  /** Plain description of what the hero faced. */
  situation: string;
  depth: Units | null;
  action: ChosenAction | { kind: 'check'; to: null };
}

interface Classified {
  scenario: Scenario | null;
  villainSeat: number | null;
  openTo: Units | null;
  threeBetTo: Units | null;
  reason: string | null;
}

function classify(prior: HandAction[], hero: number): Classified {
  const none = (reason: string): Classified => ({ scenario: null, villainSeat: null, openTo: null, threeBetTo: null, reason });
  const firstRaise = prior.findIndex((a) => a.type === 'raise');
  const raises = prior.filter((a) => a.type === 'raise');
  const heroPrior = prior.filter((a) => a.seat === hero);
  const limps = prior.slice(0, firstRaise < 0 ? prior.length : firstRaise).filter((a) => a.type === 'call');
  const callsAfter = (from: number) => prior.slice(from + 1).filter((a) => a.type === 'call' && a.seat !== hero).length;

  if (heroPrior.length === 0) {
    if (raises.length === 0) return limps.length ? none('Facing limpers') : { scenario: 'open', villainSeat: null, openTo: null, threeBetTo: null, reason: null };
    if (raises.length === 1) {
      if (limps.length) return none('Facing a raise over limpers');
      const callers = callsAfter(firstRaise);
      if (callers) return none(`Multiway: ${callers} caller${callers > 1 ? 's' : ''} after the open`);
      return { scenario: 'vs-open', villainSeat: raises[0].seat, openTo: raises[0].to ?? null, threeBetTo: null, reason: null };
    }
    return none('Facing a 3-bet before acting (cold 4-bet spot)');
  }
  if (heroPrior.length === 1 && heroPrior[0].type === 'raise' && raises.length === 2 && raises[0].seat === hero && !limps.length) {
    if (callsAfter(firstRaise) > 0) return none('Multiway 3-bet pot');
    return { scenario: 'vs-3bet', villainSeat: raises[1].seat, openTo: raises[0].to ?? null, threeBetTo: raises[1].to ?? null, reason: null };
  }
  if (heroPrior.some((a) => a.type === 'call') && raises.length) return none('Facing a raise after limping');
  return none('A later preflop decision (facing a 4-bet or more)');
}

/** Every valid preflop action taken by the hero in a hand. */
export function preflopDecisions(hand: HandRecord, rep: Replay = replayHand(hand)): PreflopDecision[] {
  if (rep.setupErrors.length) return [];
  const hero = hand.heroSeat;
  const cards = hand.holeCards[String(hero)];
  const handClass = cards && isCard(cards[0]) && isCard(cards[1]) && cards[0] !== cards[1] ? cardsToClass(cards[0], cards[1]) : null;
  const start = (seat: number) => hand.seats.find((s) => s.seat === seat)?.stack ?? null;
  const out: PreflopDecision[] = [];
  for (const r of rep.actions) {
    if (r.status !== 'ok' || r.street !== 'preflop' || r.action.seat !== hero || !r.before) continue;
    const prior = rep.actions.slice(0, r.index).map((x) => x.action);
    const c = classify(prior, hero);
    const heroStack = start(hero);
    let depth: Units | null = null;
    if (c.scenario === 'open') {
      const others = r.before.seats.filter((s) => s.seat !== hero && !s.folded).map((s) => start(s.seat));
      depth = heroStack === null || others.some((x) => x === null) ? null : Math.min(heroStack, Math.max(0, ...(others as number[])));
    } else if (c.villainSeat !== null) {
      const v = start(c.villainSeat);
      depth = heroStack === null || v === null ? null : Math.min(heroStack, v);
    }
    const heroPosition = rep.positions[hero];
    const villainPosition = c.villainSeat === null ? null : rep.positions[c.villainSeat];
    const spot: SpotQuery | null = c.scenario
      ? { gameType: hand.settings.game.type, tableSize: hand.settings.tableSize, heroPosition, scenario: c.scenario, villainPosition, depth, openTo: c.openTo, threeBetTo: c.threeBetTo }
      : null;
    const a = r.action;
    const action = a.type === 'raise' ? { kind: 'raise' as const, to: r.to } : a.type === 'check' ? { kind: 'check' as const, to: null } : { kind: a.type === 'fold' ? 'fold' as const : 'call' as const, to: null };
    out.push({
      handId: hand.id,
      handLabel: hand.label,
      playedAt: hand.playedAt,
      origin: hand.origin.kind,
      actionIndex: r.index,
      isDecisionPoint: hand.decisionPoint === r.index,
      gameType: hand.settings.game.type,
      tableSize: hand.settings.tableSize,
      heroPosition,
      handClass,
      spot,
      situation: describe(c, heroPosition, villainPosition),
      depth,
      action,
    });
  }
  return out;
}

function describe(c: Classified, hero: string, villain: string | null): string {
  const bb = (u: Units | null) => `${(u ?? 0) / 100} BB`;
  if (c.scenario === 'open') return `${hero} first in`;
  if (c.scenario === 'vs-open') return `${hero} vs ${villain} open to ${bb(c.openTo)}`;
  if (c.scenario === 'vs-3bet') return `${hero} opened ${bb(c.openTo)}, ${villain} 3-bet to ${bb(c.threeBetTo)}`;
  return `${hero}: ${c.reason}`;
}
