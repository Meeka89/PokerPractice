import { describe, expect, it } from 'vitest';
import { evaluate, straightHigh } from './evaluator.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { replayHand } from './replay.ts';
import { splitPot } from './showdown.ts';
import type { Card, HandAction, HandRecord } from './types.ts';

const ev = (s: string) => evaluate(s.split(' ') as Card[]);
const beats = (a: string, b: string) => ev(a).score > ev(b).score;
const ties = (a: string, b: string) => ev(a).score === ev(b).score;

describe('hand evaluator', () => {
  it('names every category', () => {
    expect(ev('As Ks Qs Js Ts').label).toBe('Royal flush');
    expect(ev('9h 8h 7h 6h 5h').label).toBe('Straight flush, nine high');
    expect(ev('7c 7d 7h 7s 2c').label).toBe('Four of a kind, sevens');
    expect(ev('Kc Kd Kh 4s 4c').label).toBe('Full house, kings full of fours');
    expect(ev('Ah 9h 7h 4h 2h').label).toBe('Flush, ace high');
    expect(ev('Tc 9d 8h 7s 6c').label).toBe('Straight, ten high');
    expect(ev('5c 5d 5h Ks 2c').label).toBe('Three of a kind, fives');
    expect(ev('Jc Jd 3h 3s Ac').label).toBe('Two pair, jacks and threes');
    expect(ev('Qc Qd 9h 5s 2c').label).toBe('Pair of queens');
    expect(ev('Ac Jd 9h 5s 2c').label).toBe('High card, ace');
  });

  it('handles the wheel and does not wrap straights around the ace', () => {
    expect(ev('Ac 2d 3h 4s 5c').label).toBe('Straight, five high');
    expect(beats('2c 3d 4h 5s 6c', 'Ac 2d 3h 4s 5c')).toBe(true);
    expect(ev('Qc Kd Ah 2s 3c').category).toBe('high-card');
    expect(ev('As 2s 3s 4s 5s').label).toBe('Straight flush, five high');
    expect(straightHigh([14, 2, 3, 4, 5, 6])).toBe(6);
  });

  it('picks the best five of seven, including a board that plays', () => {
    expect(ev('2c 3d Ah Kh Qh Jh Th').label).toBe('Royal flush');
    expect(ev('Kc Kd Kh 4s 4c 4d 2h').label).toBe('Full house, kings full of fours');
    expect(ev('7c 7d 7h 7s Kc Qd 2h').best).toContain('Kc'); // best kicker with quads
    expect(ev('Ah 2h 3h 4h 5h 6h 7d').label).toBe('Straight flush, six high');
  });

  it('compares kickers and recognizes exact ties', () => {
    expect(beats('Ac Ad Kh 9s 2c', 'Ac Ad Qh Js Tc')).toBe(true);
    expect(beats('Kc Kd 7h 7s 3c', 'Kh Ks 7c 7d 2c')).toBe(true); // two pair, kicker decides
    expect(ties('Ac Kd Qh Js 9c', 'Ad Kh Qs Jc 9d')).toBe(true);
    expect(beats('Kc Kd Kh 2s 2c', 'Qc Qd Qh As Ac')).toBe(true); // higher trips in full houses
    expect(beats('2h 3h 4h 5h 7h', 'Ac Kd Qh Js Tc')).toBe(true); // flush beats straight
    expect(() => evaluate(['Ac', 'Kd'])).toThrow();
  });
});

describe('splitting pots', () => {
  it('gives odd units to the first winners clockwise from the button', () => {
    expect(splitPot(101, [5, 2], 6, 6)).toEqual({ 2: 51, 5: 50 });
    expect(splitPot(100, [3, 1, 2], 2, 6)).toEqual({ 3: 34, 1: 33, 2: 33 });
    expect(splitPot(7, [4], 1, 6)).toEqual({ 4: 7 });
  });
});

/** 6-max cash (SB 0.4, BB 1), button seat 6: 1 SB, 2 BB, 3 UTG, 4 HJ, 5 CO, 6 BTN. */
function hand(edit: Partial<HandRecord>): HandRecord {
  return { ...newHand(BUILT_IN_PRESETS[0].settings, 'h'), heroSeat: 6, ...edit };
}
const f = (seat: number): HandAction => ({ seat, type: 'fold' });
const c = (seat: number): HandAction => ({ seat, type: 'call' });
const k = (seat: number): HandAction => ({ seat, type: 'check' });
const r = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });

describe('showdown outcomes in the replay', () => {
  const checkdown = [k(5), k(6), k(5), k(6), k(5), k(6)];
  const headsUp = [f(3), f(4), r(5, 250), c(6), f(1), f(2), ...checkdown];

  it('awards an uncontested pot and nets out the blinds', () => {
    const rep = replayHand(hand({ actions: [f(3), f(4), f(5), r(6, 250), f(1), f(2)] }));
    expect(rep.outcome).toMatchObject({ kind: 'uncontested', won: { 6: 240 }, unresolved: null });
    expect(rep.outcome?.net).toMatchObject({ 6: 140, 1: -40, 2: -100, 3: 0 });
  });

  it('resolves a heads-up showdown and labels the final frame', () => {
    const rep = replayHand(hand({ actions: headsUp, board: ['Ks', '7d', '2c', '9h', '3s'], holeCards: { 5: ['Kh', 'Qd'], 6: ['Ah', 'Ad'] } }));
    expect(rep.outcome?.won).toEqual({ 6: 640 });
    expect(rep.outcome?.net?.[5]).toBe(-250);
    expect(rep.frames.at(-1)?.label).toBe('BTN wins 640 with Pair of aces');
  });

  it('splits a chopped pot with the odd unit to the first seat left of the button', () => {
    const actions = [f(3), f(4), r(5, 250), c(6), c(1), f(2), k(1), k(5), k(6), k(1), k(5), k(6), k(1), k(5), k(6)];
    const rep = replayHand(hand({ actions, board: ['As', 'Kd', 'Qc', 'Jh', 'Ts'], holeCards: { 1: ['2c', '3d'], 5: ['4c', '5d'], 6: ['6c', '7d'] } }));
    // Broadway on board: everyone ties. Pot = 250×3 + 100 dead BB = 850; 850/3 = 283 r1 → SB (seat 1) first.
    expect(rep.outcome?.pots).toHaveLength(1);
    expect(rep.outcome?.won).toEqual({ 1: 284, 5: 283, 6: 283 });
    expect(Object.values(rep.outcome!.won!).reduce((a, b) => a + b)).toBe(850);
  });

  it('awards main and side pots to different players', () => {
    // UTG (300 BB short stack 30 BB) shoves, CO and BTN get it all in for 100 BB.
    const h = hand({
      actions: [r(3, 3000), f(4), r(5, 10000), c(6), f(1), f(2)],
      board: ['2c', '7d', '9h', 'Js', '4c'],
      holeCards: { 3: ['Ac', 'Ad'], 5: ['Kc', 'Kd'], 6: ['Qc', 'Qd'] },
    });
    h.seats[2].stack = 3000;
    const rep = replayHand(h);
    const o = rep.outcome!;
    expect(o.pots.map((p) => [p.amount, p.winners])).toEqual([[3000 * 3 + 140, [3]], [7000 * 2, [5]]]);
    expect(o.won).toEqual({ 3: 9140, 5: 14000 });
    expect(o.net).toMatchObject({ 3: 6140, 5: 4000, 6: -10000 });
  });

  it('leaves the winner unknown when a live hand or the board was not recorded', () => {
    const rep = replayHand(hand({ actions: headsUp, board: ['Ks', '7d', '2c', '9h', '3s'], holeCards: { 6: ['Ah', 'Ad'] } }));
    expect(rep.outcome).toMatchObject({ kind: 'showdown', won: null, net: null, unresolved: "Winner unknown: seat 5's cards not recorded" });
    const noRiver = replayHand(hand({ actions: headsUp, board: ['Ks', '7d', '2c', '9h', null], holeCards: { 5: ['Kh', 'Qd'], 6: ['Ah', 'Ad'] } }));
    expect(noRiver.outcome?.unresolved).toContain('the full board');
  });

  it('keeps an invalid showdown editable without awarding an outcome', () => {
    const holeCards: HandRecord['holeCards'] = { 5: ['2h', '3s'], 6: ['4c', '5d'] };
    for (const board of [['As', 'As', 'Qc', 'Jh', 'Ts'], ['Zz', 'Zz', 'Zz', 'Zz', 'Zz']]) {
      const rep = replayHand(hand({ actions: headsUp, board, holeCards }));
      expect(rep.status).toBe('invalid');
      expect(rep.outcome).toBeNull();
    }
  });

  it('counts a big-blind ante as the big blind\'s contribution', () => {
    const t = { ...newHand(BUILT_IN_PRESETS[1].settings, 't'), heroSeat: 6, actions: [f(3), f(4), f(5), r(6, 2500), f(1), f(2)] };
    const rep = replayHand(t);
    // BTN wins SB 0.5 + BB 1 + the 1 BB ante; the BB lost the blind and the ante.
    expect(rep.outcome?.net).toMatchObject({ 6: 250, 2: -200, 1: -50 });
  });
});
