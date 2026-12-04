import { ALL_CARDS } from './cards.ts';
import { encodeRankCard, sevenCardRanker } from './evaluator.ts';
import type { Card } from './types.ts';

export interface RunoutInput {
  hero: [Card, Card];
  opponent: [Card, Card];
  board: Card[];
}

export interface RunoutCounts {
  boards: number;
  wins: number;
  ties: number;
}

/** Win, tie, and loss probabilities conditional on facing the modeled range. */
export type ShowdownProbabilities = [win: number, tie: number, lose: number];

/** Draws an opponent combo by weight, then an unknown board without replacement. */
export function samplePreflopRunouts(hero: [Card, Card], range: { cards: [Card, Card]; weight: number }[],
  trials: number, random: () => number): ShowdownProbabilities {
  const deck = ALL_CARDS.filter((card) => !hero.includes(card)).map(encodeRankCard);
  let totalWeight = 0;
  const combos = range.map(({ cards: [a, b], weight }) => ({
    first: encodeRankCard(a), second: encodeRankCard(b), ceiling: totalWeight += weight,
  }));
  const heroHand = [...hero.map(encodeRankCard), 0, 0, 0, 0, 0];
  const opponentHand = Array<number>(7).fill(0);
  const rank = sevenCardRanker();
  let wins = 0;
  let ties = 0;
  for (let trial = 0; trial < trials; trial++) {
    const roll = random() * totalWeight;
    let low = 0;
    let high = combos.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (roll < combos[middle].ceiling) high = middle;
      else low = middle + 1;
    }
    const { first, second } = combos[low];
    opponentHand[0] = first;
    opponentHand[1] = second;
    for (let slot = 0; slot < 5; slot++) {
      let index: number;
      do {
        index = slot + Math.floor(random() * (deck.length - slot));
      } while (deck[index] === first || deck[index] === second);
      const card = deck[index];
      deck[index] = deck[slot];
      deck[slot] = card;
      heroHand[slot + 2] = card;
      opponentHand[slot + 2] = card;
    }
    const result = rank(heroHand) - rank(opponentHand);
    if (result > 0) wins++;
    else if (result === 0) ties++;
  }
  return [wins / trials, ties / trials, (trials - wins - ties) / trials];
}

/** Counts unordered boards from the cards unknown when betting closed. */
export function countRunouts({ hero, opponent, board }: RunoutInput): RunoutCounts {
  const known = new Set([...hero, ...opponent, ...board]);
  const deck = ALL_CARDS.filter((card) => !known.has(card)).map(encodeRankCard);
  const encodeHand = (cards: Card[]) => [...cards, ...board].map(encodeRankCard).concat(Array(5 - board.length).fill(0));
  const heroHand = encodeHand(hero);
  const opponentHand = encodeHand(opponent);
  const rank = sevenCardRanker();
  let wins = 0;
  let ties = 0;
  let boards = 0;
  function completeBoard(slot: number, from: number) {
    if (slot === 7) {
      const difference = rank(heroHand) - rank(opponentHand);
      if (difference > 0) wins++;
      if (difference === 0) ties++;
      boards++;
      return;
    }
    for (let i = from; i <= deck.length - (7 - slot); i++) {
      heroHand[slot] = deck[i];
      opponentHand[slot] = deck[i];
      completeBoard(slot + 1, i + 1);
    }
  }
  completeBoard(2 + board.length, 0);
  return { boards, wins, ties };
}

export function runoutKey({ hero, opponent, board }: RunoutInput) {
  return [hero, opponent, board].map((cards) => [...cards].sort().join('')).join('/');
}
