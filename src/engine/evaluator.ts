/**
 * Hold'em hand evaluation: the best five of five to seven cards, with a score
 * that orders any two hands (equal scores split the pot).
 */
import type { Card } from './types.ts';

export type HandCategory =
  | 'high-card' | 'pair' | 'two-pair' | 'trips' | 'straight' | 'flush' | 'full-house' | 'quads' | 'straight-flush';

const CATEGORIES: HandCategory[] = ['high-card', 'pair', 'two-pair', 'trips', 'straight', 'flush', 'full-house', 'quads', 'straight-flush'];
const RANKS = '23456789TJQKA';
const NAMES: Record<number, [string, string]> = {
  2: ['two', 'twos'], 3: ['three', 'threes'], 4: ['four', 'fours'], 5: ['five', 'fives'], 6: ['six', 'sixes'], 7: ['seven', 'sevens'],
  8: ['eight', 'eights'], 9: ['nine', 'nines'], 10: ['ten', 'tens'], 11: ['jack', 'jacks'], 12: ['queen', 'queens'], 13: ['king', 'kings'], 14: ['ace', 'aces'],
};

export interface HandValue {
  category: HandCategory;
  /** Higher is better; equal scores tie. */
  score: number;
  /** The five cards that make the hand. */
  best: Card[];
  label: string;
}

export const rankValue = (card: Card): number => RANKS.indexOf(card[0]) + 2;

/** Highest straight in a set of rank values (ace plays low in A-2-3-4-5); 0 if none. */
export function straightHigh(values: Iterable<number>): number {
  let mask = 0;
  for (const value of values) mask |= 1 << value;
  return maskStraightHigh(mask);
}

function maskStraightHigh(mask: number): number {
  if (mask & (1 << 14)) mask |= 1 << 1;
  for (let high = 14; high >= 5; high--) {
    const run = 31 << (high - 4);
    if ((mask & run) === run) return high;
  }
  return 0;
}

function score(category: number, a = 0, b = 0, c = 0, d = 0, e = 0): number {
  return ((((category * 15 + a) * 15 + b) * 15 + c) * 15 + d) * 15 + e;
}

function evaluate5(cards: Card[]): Omit<HandValue, 'best' | 'label'> & { tiebreak: number[] } {
  const values = cards.map(rankValue).sort((a, b) => b - a);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  const high = straightHigh(values);
  const counts = new Map<number, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  // Groups ordered by size, then rank: e.g. full house [[9,3],[4,2]].
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const byGroup = groups.map(([v]) => v);
  const shape = groups.map(([, n]) => n).join('');
  let cat: number;
  let tiebreak: number[];
  if (high && flush) [cat, tiebreak] = [8, [high]];
  else if (shape === '41') [cat, tiebreak] = [7, byGroup];
  else if (shape === '32') [cat, tiebreak] = [6, byGroup];
  else if (flush) [cat, tiebreak] = [5, values];
  else if (high) [cat, tiebreak] = [4, [high]];
  else if (shape === '311') [cat, tiebreak] = [3, byGroup];
  else if (shape === '221') [cat, tiebreak] = [2, byGroup];
  else if (shape === '2111') [cat, tiebreak] = [1, byGroup];
  else [cat, tiebreak] = [0, values];
  return { category: CATEGORIES[cat], score: score(cat, ...tiebreak), tiebreak };
}

export const encodeRankCard = (card: Card) => (rankValue(card) << 2) | 'cdhs'.indexOf(card[1]);
const highestRank = (mask: number) => 31 - Math.clz32(mask);

/** Scores seven distinct encoded cards with the same ordering as evaluate(). */
export function sevenCardRanker() {
  const rankCounts = new Uint8Array(15);
  const suitCounts = new Uint8Array(4);
  const suitMasks = new Uint16Array(4);
  return (cards: number[]): number => {
    rankCounts.fill(0);
    suitCounts.fill(0);
    suitMasks.fill(0);
    let ranks = 0;
    let pairs = 0;
    let trips = 0;
    let quads = 0;
    let flush = -1;
    for (const card of cards) {
      const rank = card >> 2;
      const suit = card & 3;
      const bit = 1 << rank;
      ranks |= bit;
      suitMasks[suit] |= bit;
      if (++suitCounts[suit] === 5) flush = suit;
      const count = ++rankCounts[rank];
      if (count === 2) pairs |= bit;
      else if (count === 3) trips |= bit;
      else if (count === 4) quads = rank;
    }

    if (flush >= 0) {
      let suited = suitMasks[flush];
      const high = maskStraightHigh(suited);
      if (high) return score(8, high);
      // Five cards of one suit leave at most two more cards, too few for quads or a full house.
      const a = highestRank(suited); suited ^= 1 << a;
      const b = highestRank(suited); suited ^= 1 << b;
      const c = highestRank(suited); suited ^= 1 << c;
      const d = highestRank(suited); suited ^= 1 << d;
      return score(5, a, b, c, d, highestRank(suited));
    }
    if (quads) return score(7, quads, highestRank(ranks ^ (1 << quads)));
    const three = trips ? highestRank(trips) : 0;
    const fullHousePair = pairs & ~(1 << three);
    if (three && fullHousePair) return score(6, three, highestRank(fullHousePair));
    const straight = maskStraightHigh(ranks);
    if (straight) return score(4, straight);
    if (three) {
      const kickers = ranks ^ (1 << three);
      const high = highestRank(kickers);
      return score(3, three, high, highestRank(kickers ^ (1 << high)));
    }
    if (pairs) {
      const pair = highestRank(pairs);
      const otherPairs = pairs ^ (1 << pair);
      const kickers = ranks ^ (1 << pair);
      if (otherPairs) {
        const second = highestRank(otherPairs);
        return score(2, pair, second, highestRank(kickers ^ (1 << second)));
      }
      const high = highestRank(kickers);
      const rest = kickers ^ (1 << high);
      const second = highestRank(rest);
      return score(1, pair, high, second, highestRank(rest ^ (1 << second)));
    }
    const a = highestRank(ranks); ranks ^= 1 << a;
    const b = highestRank(ranks); ranks ^= 1 << b;
    const c = highestRank(ranks); ranks ^= 1 << c;
    const d = highestRank(ranks); ranks ^= 1 << d;
    return score(0, a, b, c, d, highestRank(ranks));
  };
}

function describe(category: HandCategory, t: number[]): string {
  const one = (v: number) => NAMES[v][0];
  const many = (v: number) => NAMES[v][1];
  switch (category) {
    case 'straight-flush': return t[0] === 14 ? 'Royal flush' : `Straight flush, ${one(t[0])} high`;
    case 'quads': return `Four of a kind, ${many(t[0])}`;
    case 'full-house': return `Full house, ${many(t[0])} full of ${many(t[1])}`;
    case 'flush': return `Flush, ${one(t[0])} high`;
    case 'straight': return `Straight, ${one(t[0])} high`;
    case 'trips': return `Three of a kind, ${many(t[0])}`;
    case 'two-pair': return `Two pair, ${many(t[0])} and ${many(t[1])}`;
    case 'pair': return `Pair of ${many(t[0])}`;
    default: return `High card, ${one(t[0])}`;
  }
}

/** Best five-card hand from 5–7 cards. */
export function evaluate(cards: Card[]): HandValue {
  if (cards.length < 5 || cards.length > 7) throw new Error(`Need 5 to 7 cards, got ${cards.length}`);
  let best: (ReturnType<typeof evaluate5> & { cards: Card[] }) | null = null;
  for (const five of fiveCardSubsets(cards)) {
    const v = evaluate5(five);
    if (!best || v.score > best.score) best = { ...v, cards: five };
  }
  const b = best!;
  return { category: b.category, score: b.score, best: b.cards, label: describe(b.category, b.tiebreak) };
}

/** Every 5-card subset (1, 6, or 21 of them for 5, 6, or 7 cards). */
function fiveCardSubsets(cards: Card[]): Card[][] {
  const out: Card[][] = [];
  const pick = (start: number, chosen: Card[]) => {
    if (chosen.length === 5) return void out.push(chosen);
    for (let i = start; i <= cards.length - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return out;
}
