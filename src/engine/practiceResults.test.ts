import { describe, expect, it } from 'vitest';
import { countRunouts, runoutKey } from './allInEquity.ts';
import { ALL_CARDS } from './cards.ts';
import { seededRandom } from './drill.ts';
import { encodeRankCard, evaluate, sevenCardRanker } from './evaluator.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { allInAdjustedNet, practiceResult, practiceResultBB } from './practiceResults.ts';
import type { HandAction, HandRecord } from './types.ts';

const call = (seat: number): HandAction => ({ seat, type: 'call' });
const check = (seat: number): HandAction => ({ seat, type: 'check' });
const fold = (seat: number): HandAction => ({ seat, type: 'fold' });
const raise = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });
const bet = (seat: number, to: number): HandAction => ({ seat, type: 'bet', to });

function fixture(size: number = 2): HandRecord {
  return {
    ...newHand({ ...BUILT_IN_PRESETS[0].settings, tableSize: size, defaultStack: 5000 }, 'test'),
    heroSeat: 2,
    origin: { kind: 'simulated', start: { kind: 'fresh' }, seed: 2, firstHeroAction: 0, opponents: [] },
    holeCards: { 1: ['Ks', 'Kd'], 2: ['As', 'Ad'] },
    board: ['Ah', 'Kh', '2c', '3d', '7c'],
    actions: [call(2), check(1), check(1), check(2), bet(1, 4900), call(2)],
  };
}

describe('runout enumeration', () => {
  it('uses the existing hand ranking for wheels, flushes, multiple pairs, and random seven-card hands', () => {
    const quick = sevenCardRanker();
    const targeted = [
      ['As', '2s', '3s', '4s', '5s', '9c', '9h'], ['Ks', 'Kd', 'Kh', 'Qs', 'Qh', 'Qd', 'Ac'],
      ['Ks', 'Kd', 'Kh', 'Kc', 'Qh', 'Qd', 'Ac'], ['As', 'Kd', 'Ah', 'Ks', 'Qh', 'Qd', '9c'],
      ['As', 'Ks', 'Qs', '7s', '6s', '4s', '2s'], ['As', '5h', '4h', '2d', '3s', '9c', '9h'],
    ];
    const random = seededRandom(19);
    for (let i = 0; i < 1000; i++) {
      const deck = ALL_CARDS.slice();
      targeted.push(Array.from({ length: 7 }, () => deck.splice(Math.floor(random() * deck.length), 1)[0]));
    }
    for (const hand of targeted) expect(quick(hand.map(encodeRankCard)), hand.join(' ')).toBe(evaluate(hand).score);
  });

  it('enumerates preflop combinations and gives the same pool when only the final runout changes', () => {
    const input = { hero: ['As', 'Ad'], opponent: ['Ks', 'Kd'], board: [] } as const;
    const counts = countRunouts({ hero: [...input.hero], opponent: [...input.opponent], board: [] });
    expect(counts.boards).toBe(1712304);
    expect(counts.ties).toBeGreaterThan(0);
    expect(counts.wins / counts.boards).toBeGreaterThan(0.8);
    expect(runoutKey({ hero: ['As', 'Ad'], opponent: ['Ks', 'Kd'], board: ['2c', 'Ah', 'Kh'] }))
      .toBe(runoutKey({ hero: ['Ad', 'As'], opponent: ['Kd', 'Ks'], board: ['Ah', 'Kh', '2c'] }));
  });

  it('agrees with the ordinary evaluator for every river, including ties', () => {
    const hero: [string, string] = ['Ah', 'Ad'];
    const opponent: [string, string] = ['Kh', 'Kd'];
    const board = ['As', 'Ks', 'Qs', 'Js'];
    const remaining = ALL_CARDS.filter((card) => ![...board, ...hero, ...opponent].includes(card));
    const outcomes = remaining.map((card) => evaluate([...board, card, ...hero]).score - evaluate([...board, card, ...opponent]).score);
    expect(countRunouts({ hero, opponent, board })).toEqual({ boards: 44, wins: outcomes.filter((score) => score > 0).length,
      ties: outcomes.filter((score) => score === 0).length });
    expect(outcomes).toContain(0);
  });
});

describe('practice results in chips', () => {
  it('keeps the same adjustment on a winning and a losing runout after betting closes', () => {
    const winning = fixture();
    const losing = { ...winning, board: [...winning.board.slice(0, 4), 'Kc'] };
    const first = practiceResult(winning)!;
    const second = practiceResult(losing)!;
    expect(first).toMatchObject({ game: 'cash', sample: 'fresh', net: 5000, bigBlind: 100,
      allIn: { street: 'turn', contributed: 5000, winAward: 10000, tieAward: 5000, lossAward: 0 } });
    expect(second.net).toBe(-5000);
    expect(first.allIn).toEqual(second.allIn);
    const runouts = countRunouts(first.allIn!.cards);
    expect(runouts).toEqual({ boards: 44, wins: 43, ties: 0 });
    expect(allInAdjustedNet(first.allIn!, runouts) / first.bigBlind).toBeCloseTo(47.727, 3);
    // Acceptance example uses an exact 70% equity and a 100 BB pot.
    expect(allInAdjustedNet(first.allIn!, { boards: 10, wins: 7, ties: 0 }) / first.bigBlind).toBe(20);
    expect(allInAdjustedNet(second.allIn!, { boards: 10, wins: 6, ties: 2 }) / second.bigBlind).toBe(20);
    const adjusted = allInAdjustedNet(second.allIn!, { boards: 10, wins: 7, ties: 0 });
    expect(practiceResultBB(second, second.net, 'net')).toBe(-50);
    expect(practiceResultBB(second, second.net, 'after-posts')).toBe(-49.6);
    expect(practiceResultBB(second, adjusted, 'after-posts')).toBe(20.4);
  });

  it('uses matched chips after the excess is returned, includes dead chips and respects odd units on ties', () => {
    const hand = fixture(3);
    hand.settings.blinds = { ...hand.settings.blinds, sb: 41 };
    hand.seats[2].stack = 6000;
    hand.holeCards = { 2: ['As', 'Ad'], 3: ['Ks', 'Kd'] };
    hand.actions = [raise(3, 6000), fold(1), call(2)];
    const result = practiceResult(hand)!;
    expect(result.net).toBe(5041);
    expect(result.allIn).toMatchObject({ street: 'preflop', contributed: 5000, winAward: 10041, tieAward: 5021 });
    expect(allInAdjustedNet(result.allIn!, { boards: 1, wins: 0, ties: 1 })).toBe(21);
  });

  it('keeps real, unfinished, and unresolved hands outside the results, and labels legacy targeted practice', () => {
    const hand = fixture();
    expect(practiceResult({ ...hand, origin: { kind: 'real' } })).toBeNull();
    expect(practiceResult({ ...hand, actions: hand.actions.slice(0, -1) })).toBeNull();
    expect(practiceResult({ ...hand, holeCards: { 2: ['As', null] } })).toBeNull();
    const copied = { ...hand, origin: { kind: 'practice' as const, sourceHandId: 'real', sourceActionIndex: 4 }, actions: [raise(2, 250), fold(1)] };
    expect(practiceResult(copied)).toMatchObject({ sample: 'targeted', net: 100, allIn: null });
  });

  it('identifies random and custom tables and accounts for the big blind and its ante', () => {
    const hand = fixture(3);
    hand.settings = { ...BUILT_IN_PRESETS[1].settings, tableSize: 3 };
    hand.actions = [raise(3, 250), fold(1), fold(2)];
    hand.origin = { kind: 'simulated', start: { kind: 'fresh', random: { opponents: 'mixed' } }, seed: 4, firstHeroAction: 2, opponents: [] };
    const result = practiceResult(hand)!;
    expect(result).toMatchObject({ tableSetup: 'random', sample: 'fresh', heroPosition: 'BB', forcedPosts: 200, net: -200 });
    expect(practiceResultBB(result, result.net, 'net')).toBe(-2);
    expect(practiceResultBB(result, result.net, 'after-posts')).toBe(0);

    const cash = fixture();
    cash.actions = [fold(2)];
    expect(practiceResult(cash)).toMatchObject({ tableSetup: 'custom', heroPosition: 'BTN/SB', forcedPosts: 40, net: -40 });
  });

  it('uses the chips actually posted for capped antes, per-player antes and automatic returns', () => {
    const short = fixture();
    short.heroSeat = 1;
    short.settings = { ...BUILT_IN_PRESETS[1].settings, tableSize: 2 };
    short.seats[0].stack = 130;
    short.actions = [call(2)];
    expect(practiceResult(short)).toMatchObject({ heroPosition: 'BB', forcedPosts: 130 });

    const ante = fixture(3);
    ante.heroSeat = 3;
    ante.settings.blinds = { ...ante.settings.blinds, ante: 20, anteType: 'each' };
    ante.actions = [fold(3), fold(1)];
    expect(practiceResult(ante)).toMatchObject({ heroPosition: 'BTN', forcedPosts: 20, net: -20 });

    const returned = fixture();
    returned.heroSeat = 1;
    returned.seats[0].stack = 100;
    returned.seats[1].stack = 40;
    returned.actions = [];
    const result = practiceResult(returned)!;
    expect(result).toMatchObject({ forcedPosts: 100, net: -40 });
    expect(practiceResultBB(result, result.net, 'after-posts')).toBe(0.6);
  });

  it('uses the actual result for a river all-in and a multiway pot', () => {
    const river = fixture();
    river.actions.splice(4, 0, check(1), check(2));
    expect(practiceResult(river)).toMatchObject({ net: 5000, allIn: null });
    const multiway = fixture(3);
    multiway.holeCards[3] = ['Qs', 'Qd'];
    multiway.actions = [raise(3, 5000), call(1), call(2)];
    expect(practiceResult(multiway)).toMatchObject({ net: 10000, allIn: null });
  });
});
