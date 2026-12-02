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
