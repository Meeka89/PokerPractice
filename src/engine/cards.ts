import type { Card, MaybeCard } from './types.ts';

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export const SUITS = ['s', 'h', 'd', 'c'] as const;
export const SUIT_SYMBOL: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const SUIT_NAME: Record<string, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };

export const ALL_CARDS: Card[] = RANKS.flatMap((r) => SUITS.map((s) => `${r}${s}`));

export function isCard(value: unknown): value is Card {
  return typeof value === 'string' && /^[AKQJT2-9][shdc]$/.test(value);
}

/** Normalizes user text like "ah", "10h" or "A♥" to "Ah"; returns null if invalid. */
export function parseCard(text: string): Card | null {
  let t = text.trim();
  if (!t) return null;
  t = t.replace('10', 'T').replace('♠', 's').replace('♥', 'h').replace('♦', 'd').replace('♣', 'c');
  const card = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  return isCard(card) ? card : null;
}

export function cardLabel(card: MaybeCard): string {
  if (!card) return '??';
  return `${card[0] === 'T' ? '10' : card[0]}${SUIT_SYMBOL[card[1]]}`;
}

export function boardCardsForStreet(street: string): number {
  switch (street) {
    case 'flop':
      return 3;
    case 'turn':
      return 4;
    case 'river':
    case 'showdown':
      return 5;
    default:
      return 0;
  }
}
