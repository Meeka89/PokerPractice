/**
 * The 169 starting-hand classes, the 13×13 grid layout, combos, and a parser
 * for common range notation ("22+, A2s+, KTo+, A5s-A2s, AJo:50").
 */
import type { Card } from './types.ts';

export const RANK_ORDER = 'AKQJT98765432';
/** "AA", "AKs" (suited), or "AKo" (offsuit). */
export type HandClass = string;

/** Grid cell: pairs on the diagonal, suited above it, offsuit below it. */
export function classAt(row: number, col: number): HandClass {
  const a = RANK_ORDER[row];
  const b = RANK_ORDER[col];
  if (row === col) return a + b;
  return row < col ? `${a}${b}s` : `${b}${a}o`;
}

export const ALL_CLASSES: HandClass[] = Array.from({ length: 169 }, (_, i) => classAt(Math.floor(i / 13), i % 13));
const CLASS_SET = new Set(ALL_CLASSES);

export function isHandClass(value: unknown): value is HandClass {
  return typeof value === 'string' && CLASS_SET.has(value);
}

export function classPosition(c: HandClass): { row: number; col: number } {
  const hi = RANK_ORDER.indexOf(c[0]);
  const lo = RANK_ORDER.indexOf(c[1]);
  if (c.length === 2) return { row: hi, col: hi };
  return c[2] === 's' ? { row: hi, col: lo } : { row: lo, col: hi };
}

export function comboCount(c: HandClass): number {
  return c.length === 2 ? 6 : c[2] === 's' ? 4 : 12;
}

export function classKind(c: HandClass): 'pair' | 'suited' | 'offsuit' {
  return c.length === 2 ? 'pair' : c[2] === 's' ? 'suited' : 'offsuit';
}

export function cardsToClass(a: Card, b: Card): HandClass {
  let [hi, lo] = [a, b];
  if (RANK_ORDER.indexOf(a[0]) > RANK_ORDER.indexOf(b[0])) [hi, lo] = [b, a];
  if (hi[0] === lo[0]) return hi[0] + lo[0];
  return `${hi[0]}${lo[0]}${hi[1] === lo[1] ? 's' : 'o'}`;
}

const SUITS = ['s', 'h', 'd', 'c'];

/** Every concrete two-card combo of a class. */
export function classCombos(c: HandClass): [Card, Card][] {
  const out: [Card, Card][] = [];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const a = `${c[0]}${SUITS[i]}`;
      const b = `${c[1]}${SUITS[j]}`;
      if (c.length === 2 ? j <= i : c[2] === 's' ? i !== j : i === j) continue;
      out.push([a, b]);
    }
  }
  return out;
}

export interface ParsedRange {
  /** Weight per class, 1–100 (percent). */
  weights: Map<HandClass, number>;
  errors: string[];
}

const rankIdx = (r: string) => RANK_ORDER.indexOf(r);

/** Expands one token without weight into its classes, or null if invalid. */
function expandToken(token: string): HandClass[] | null {
  const t = token.trim();
  // Pair forms: "TT", "TT+", "77-55"
  let m = /^([AKQJT2-9])\1(\+)?$/.exec(t);
  if (m) {
    const start = rankIdx(m[1]);
    const end = m[2] ? 0 : start;
    return range(end, start).map((i) => RANK_ORDER[i] + RANK_ORDER[i]);
  }
  m = /^([AKQJT2-9])\1-([AKQJT2-9])\2$/.exec(t);
  if (m) {
    const [a, b] = [rankIdx(m[1]), rankIdx(m[2])];
    return range(Math.min(a, b), Math.max(a, b)).map((i) => RANK_ORDER[i] + RANK_ORDER[i]);
  }
  // Non-pair forms: "AKs", "AK", "A2s+", "A5s-A2s"
  m = /^([AKQJT2-9])([AKQJT2-9])([so])?(\+)?$/.exec(t);
  if (m && m[1] !== m[2]) {
    const [hi, lo] = [rankIdx(m[1]), rankIdx(m[2])];
    if (hi > lo) return null; // must be written high card first
    const kickers = m[4] ? range(hi + 1, lo) : [lo];
    return kickers.flatMap((k) => suitedForms(m![1], RANK_ORDER[k], m![3]));
  }
  m = /^([AKQJT2-9])([AKQJT2-9])([so])?-([AKQJT2-9])([AKQJT2-9])([so])?$/.exec(t);
  if (m && m[1] === m[4] && m[3] === m[6] && m[1] !== m[2] && m[4] !== m[5]) {
    const hi = rankIdx(m[1]);
    const [k1, k2] = [rankIdx(m[2]), rankIdx(m[5])];
    if (k1 <= hi || k2 <= hi) return null;
    return range(Math.min(k1, k2), Math.max(k1, k2)).flatMap((k) => suitedForms(m![1], RANK_ORDER[k], m![3]));
  }
  return null;
}

function suitedForms(hi: string, lo: string, suit: string | undefined): HandClass[] {
  return suit ? [`${hi}${lo}${suit}`] : [`${hi}${lo}s`, `${hi}${lo}o`];
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Parses comma- or space-separated range notation with optional ":weight" (1–100). */
export function parseRange(text: string): ParsedRange {
  const weights = new Map<HandClass, number>();
  const errors: string[] = [];
  for (const raw of text.split(/[,\s]+/).filter(Boolean)) {
    const [body, w] = raw.split(':');
    const weight = w === undefined ? 100 : Number(w);
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      errors.push(`"${raw}": weight must be a whole percent from 1 to 100`);
      continue;
    }
    const classes = expandToken(body);
    if (!classes) {
      errors.push(`"${raw}" is not range notation (examples: 22+, A2s+, KTo+, A5s-A2s, AK, AJo:50)`);
      continue;
    }
    classes.forEach((c) => weights.set(c, weight));
  }
  return { weights, errors };
}

/** Takes the passive portion of a participation range after its raises. */
export function remainingCalls(continueRange: string, ...raiseRanges: string[]): string {
  const read = (range: string) => {
    const { weights, errors } = parseRange(range);
    if (errors.length) throw new Error(errors.join(', '));
    return weights;
  };
  const raises = raiseRanges.map(read);
  return [...read(continueRange)].flatMap(([hand, total]) => {
    const frequency = total - raises.reduce((sum, range) => sum + (range.get(hand) ?? 0), 0);
    return frequency > 0 ? [`${hand}:${frequency}`] : [];
  }).join(', ');
}
