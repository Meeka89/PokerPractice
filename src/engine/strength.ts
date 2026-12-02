/**
 * Hand strength for simulated opponents: a preflop ranking of the 169 hand
 * classes (equity against a random hand) and a coarse postflop category from
 * an opponent's own cards and the visible board.
 */
import { evaluate, rankValue, straightHigh } from './evaluator.ts';
import { PREFLOP_EQUITY_ORDER } from './preflopOrder.ts';
import { comboCount, type HandClass } from './range.ts';
import type { Card } from './types.ts';

/** All 169 classes from strongest to weakest by all-in equity against a random hand. */
export const PREFLOP_ORDER: HandClass[] = PREFLOP_EQUITY_ORDER;

const PREFLOP_RANK = new Map(PREFLOP_ORDER.map((c, i) => [c, i]));

/** Share of all 1326 combos at least as strong as each class (0–100). */
const CUMULATIVE = (() => {
  let combos = 0;
  return new Map(PREFLOP_ORDER.map((c) => {
    combos += comboCount(c);
    return [c, (combos / 1326) * 100];
  }));
})();

/** True when the class is inside the strongest `pct` percent of hands. */
export function inTopPercent(c: HandClass, pct: number): boolean {
  if (pct <= 0) return false;
  // A class is in when the range reaches at least halfway through it.
  const end = CUMULATIVE.get(c)!;
  const start = end - (comboCount(c) / 1326) * 100;
  return pct >= (start + end) / 2;
}

export function topPercent(pct: number): HandClass[] {
  return PREFLOP_ORDER.filter((c) => inTopPercent(c, pct));
}

export function preflopRank(c: HandClass): number {
  return PREFLOP_RANK.get(c)!;
}

export type Strength = 'monster' | 'strong' | 'medium' | 'draw' | 'weak';
export const STRENGTHS: Strength[] = ['monster', 'strong', 'medium', 'draw', 'weak'];

export const STRENGTH_LABELS: Record<Strength, string> = {
  monster: 'Monster (two pair with both cards, sets, straights or better)',
  strong: 'Strong (overpair, or top pair with a ten or better kicker)',
  medium: 'Medium (other pairs that use a hole card)',
  draw: 'Draw (flush draw or open-ended straight draw)',
  weak: 'Weak (nothing that uses your cards)',
};

/** Coarse strength of hole cards on a flop, turn, or river. Only cards the player holds count. */
export function postflopStrength(hole: [Card, Card], board: Card[]): Strength {
  const all = [...hole, ...board];
  const made = evaluate(all);
  const boardPlays = board.length === 5 && evaluate(board).score >= made.score;
  const big = ['straight', 'flush', 'full-house', 'quads', 'straight-flush'].includes(made.category);
  if (big && !boardPlays) return 'monster';

  const [h1, h2] = hole.map(rankValue);
  const boardRanks = board.map(rankValue);
  const count = (r: number) => all.filter((c) => rankValue(c) === r).length;
  if ([h1, h2].some((r) => count(r) >= 3 && boardRanks.includes(r))) return 'monster'; // set or trips with a hole card
  if (h1 !== h2 && boardRanks.includes(h1) && boardRanks.includes(h2)) return 'monster'; // two pair using both cards

  const top = Math.max(...boardRanks);
  if (h1 === h2) return h1 > top ? 'strong' : 'medium'; // overpair, or a pocket pair below the top card
  const paired = [h1, h2].find((r) => boardRanks.includes(r));
  if (paired !== undefined) {
    const kicker = paired === h1 ? h2 : h1;
    return paired === top && kicker >= 10 ? 'strong' : 'medium';
  }

  if (board.length < 5) {
    const suits = all.map((c) => c[1]);
    const flushDraw = hole.some((c) => suits.filter((s) => s === c[1]).length === 4);
    const ranks = all.map(rankValue);
    const current = straightHigh(ranks);
    let outs = 0;
    for (let r = 2; r <= 14; r++) if (!ranks.includes(r) && straightHigh([...ranks, r]) > current) outs++;
    if (flushDraw || (outs >= 2 && current === 0)) return 'draw';
  }
  return 'weak';
}
