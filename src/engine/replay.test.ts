import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { computePots, replayHand } from './replay.ts';
import type { GameSettings, HandAction, HandRecord } from './types.ts';

// The engine is unit-agnostic, so these fixtures use small integer units
// (bb = 5 and bb = 20) to keep the arithmetic easy to read.
const cash: GameSettings = {
  game: { type: 'cash', stakes: { sb: 2, bb: 5 } }, tableSize: 6, blinds: { sb: 2, bb: 5, ante: 0, anteType: 'none' }, defaultStack: 500,
};
const hyper: GameSettings = {
  game: { type: 'tournament', buyIn: 200, format: 'hyper', name: '', level: 1, playersRemaining: null },
  tableSize: 6, blinds: { sb: 10, bb: 20, ante: 20, anteType: 'bb' }, defaultStack: 500,
};

/** 6-max, button seat 6 → seat1 SB, seat2 BB, seat3 UTG, seat4 HJ, seat5 CO, seat6 BTN. */
function hand(settings = cash, edit: Partial<HandRecord> = {}): HandRecord {
  return { ...newHand(settings, 'h1', '2026-11-28T00:00:00.000Z'), ...edit };
}
const f = (seat: number): HandAction => ({ seat, type: 'fold' });
const c = (seat: number): HandAction => ({ seat, type: 'call' });
const k = (seat: number): HandAction => ({ seat, type: 'check' });
const r = (seat: number, to: number): HandAction => ({ seat, type: 'raise', to });
const b = (seat: number, to: number): HandAction => ({ seat, type: 'bet', to });


describe('positions and preflop order', () => {
  it('names 6-max positions and starts with UTG', () => {
    const rep = replayHand(hand());
    expect(rep.positions).toEqual({ 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'HJ', 5: 'CO', 6: 'BTN' });
    expect(rep.next?.seat).toBe(3);
    expect(rep.next?.toCall).toBe(5);
    expect(rep.frames[0].potTotal).toBe(7);
  });

  it('heads-up: button posts the small blind and acts first preflop, last postflop', () => {
    const h = hand({ ...cash, tableSize: 2 }, {
      seats: [{ seat: 1, name: '', stack: 500, type: 'unknown' as const }, { seat: 2, name: '', stack: 500, type: 'unknown' as const }],
      buttonSeat: 1, heroSeat: 1,
    });
    const rep = replayHand({ ...h, actions: [c(1), k(2)], board: ['As', 'Kd', '2c'] });
    expect(rep.positions).toEqual({ 1: 'BTN/SB', 2: 'BB' });
    expect(rep.actions.every((a) => a.status === 'ok')).toBe(true);
    expect(rep.final?.phase).toBe('flop');
    expect(rep.next?.seat).toBe(2);
  });

  it('rejects out-of-turn actions and blocks everything after', () => {
    const rep = replayHand(hand(cash, { actions: [f(4), f(5)] }));
    expect(rep.actions[0].status).toBe('invalid');
    expect(rep.actions[0].message).toContain('UTG');
    expect(rep.actions[1].status).toBe('blocked');
    expect(rep.status).toBe('invalid');
  });
});

describe('$0.02/$0.05 cash hand', () => {
  // UTG folds, HJ raises to 0.15, CO folds, BTN 3-bets to 0.45, SB/BB fold, HJ calls.
  const actions = [f(3), r(4, 15), f(5), r(6, 45), f(1), f(2), c(4)];

  it('tracks pot, stacks, and amount to call', () => {
    const rep = replayHand(hand(cash, { actions, board: ['Ah', '7c', '2d'] }));
    expect(rep.actions.every((a) => a.status === 'ok')).toBe(true);
    const beforeCall = rep.actions[6];
    expect(beforeCall.legal?.toCall).toBe(30);
    expect(beforeCall.legal?.position).toBe('HJ');
    expect(rep.final?.phase).toBe('flop');
    expect(rep.frames.at(-1)?.potTotal).toBe(2 + 5 + 45 + 45);
    const hj = rep.final!.seats.find((s) => s.seat === 4)!;
    expect(hj.stack).toBe(455);
    expect(rep.next?.seat).toBe(4); // HJ first to act postflop vs BTN
    expect(rep.status).toBe('partial');
  });

  it('enforces the minimum raise', () => {
    const rep = replayHand(hand(cash, { actions: [f(3), r(4, 15), f(5), r(6, 20)] }));
    expect(rep.actions[3].status).toBe('invalid');
    expect(rep.actions[3].message).toBe('Minimum raise is to 25');
  });

  it('editing a raise size recalculates and flags a later impossible raise', () => {
    const edited = [...actions];
    edited[1] = r(4, 50); // HJ opened bigger; BTN's "3-bet to 0.45" is now below the bet.
    const rep = replayHand(hand(cash, { actions: edited }));
    expect(rep.actions[1].status).toBe('ok');
    expect(rep.actions[3].status).toBe('invalid');
    expect(rep.actions[3].message).toBe('Raise must be more than 50');
    expect(rep.actions[4].status).toBe('blocked');
  });

  it('editing a raise size re-derives a later call amount', () => {
    const edited = [...actions];
    edited[3] = r(6, 60);
    const rep = replayHand(hand(cash, { actions: edited }));
    expect(rep.actions[6].added).toBe(45);
    expect(rep.frames.at(-1)?.potTotal).toBe(2 + 5 + 60 + 60);
  });

  it('returns the uncalled bet and awards the pot when everyone folds', () => {
    const rep = replayHand(hand(cash, { actions: [f(3), f(4), f(5), r(6, 15), f(1), f(2)] }));
    expect(rep.status).toBe('complete');
    expect(rep.final?.winner).toBe(6);
    const btn = rep.final!.seats.find((s) => s.seat === 6)!;
    expect(btn.stack).toBe(495); // 10 of the 15 returned; 5 matched by the BB
    expect(rep.frames.at(-1)?.potTotal).toBe(12);
  });

  it('gives the big blind the option after limps', () => {
    const rep = replayHand(hand(cash, { actions: [c(3), f(4), f(5), f(6), c(1)] }));
    expect(rep.next?.seat).toBe(2);
    expect(rep.next?.canCheck).toBe(true);
    expect(rep.next?.minTo).toBe(10);
  });

  it('does not allow folding when checking is free', () => {
    const rep = replayHand(hand(cash, { actions: [c(3), f(4), f(5), f(6), c(1), f(2)] }));
    expect(rep.actions[5].message).toBe('Cannot fold when checking is free');
  });

  it('accepts a partial hand that ends at a hero decision', () => {
    const h = hand(cash, { heroSeat: 6, actions: [f(3), r(4, 15), f(5)], decisionPoint: 3 });
    const rep = replayHand(h);
    expect(rep.status).toBe('partial');
    expect(rep.unrecordedRemainder).toBe(true);
    expect(rep.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(replayHand({ ...h, decisionPoint: 2 }).issues.some((i) => i.message.includes('decision point'))).toBe(true);
  });

  it('keeps unknown stacks explicit', () => {
    const h = hand(cash, { actions: [r(3, 2000)] });
    h.seats[2].stack = null;
    const rep = replayHand(h);
    expect(rep.actions[0].status).toBe('ok');
    expect(rep.final!.seats[2].stack).toBeNull();
    // The CO's known 500 stack caps the call against the unknown-stack raiser.
    expect(rep.next?.toCall).toBe(500);
    expect(rep.next?.callIsAllIn).toBe(true);
  });
});

describe('all-ins, side pots, and reopening', () => {
  it('reopens for the original raiser but not a caller of the first short shove', () => {
    const h = hand(cash, { actions: [r(3, 15), r(4, 20), c(5), r(6, 25), f(1), f(2)] });
    h.seats[3].stack = 20;
    h.seats[5].stack = 25;
    expect(replayHand(h).next).toMatchObject({ seat: 3, canAggress: true, minTo: 35 });
    expect(replayHand({ ...h, actions: [...h.actions, c(3)] }).next)
      .toMatchObject({ seat: 5, toCall: 5, canAggress: false });
    expect(replayHand({ ...h, actions: [...h.actions, r(3, 35)] }).actions.at(-1)?.status).toBe('ok');
  });

  it('charges the small blind only the actual outstanding chips after folds to a short BB', () => {
    const h = hand(cash, { actions: [f(3), f(4), f(5), f(6)] });
    h.seats[1].stack = 4;
    expect(replayHand(h).frames[0].legal?.toCall).toBe(5);
    expect(replayHand(h).next).toMatchObject({ seat: 1, facing: 4, toCall: 2, canAggress: false });
    const called = replayHand({ ...h, actions: [...h.actions, c(1)] });
    expect(called.actions.at(-1)?.added).toBe(2);
    expect(called.frames.at(-1)?.potTotal).toBe(8);
    h.seats[1].stack = 1;
    const covered = replayHand(h);
    expect(covered.final?.phase).toBe('showdown');
    expect(covered.frames.at(-1)?.potTotal).toBe(2);
  });

  it('builds a side pot and runs out the board when players are all-in', () => {
    const h = hand(cash, { actions: [r(3, 100), f(4), f(5), c(6), f(1), r(2, 500), c(3), c(6)] });
    h.seats[2].stack = 300; // UTG short
    h.seats[1].stack = 500; // BB
    h.seats[5].stack = 800; // BTN covers
    const rep = replayHand(h);
    // UTG all-in call for 300 total is capped by stack.
    expect(rep.actions[6].added).toBe(200);
    expect(rep.actions[6].allIn).toBe(true);
    expect(rep.actions[7].added).toBe(400);
    expect(rep.final?.phase).toBe('showdown');
    const pots = computePots(rep.final!);
    expect(pots).toEqual([
      { amount: 300 * 3 + 2, eligible: [2, 3, 6] },
      { amount: 200 * 2, eligible: [2, 6] },
    ]);
    expect(rep.frames.filter((fr) => fr.kind === 'street').length).toBe(3);
  });

  it('an incomplete all-in raise does not reopen raising for a player who acted', () => {
    // Flop: SB bets 100, BB all-in for 150 (incomplete), SB may only call or fold.
    const h = hand({ ...cash, tableSize: 3 }, {
      seats: [{ seat: 1, name: '', stack: 1000, type: 'unknown' as const }, { seat: 2, name: '', stack: 160, type: 'unknown' as const }, { seat: 3, name: '', stack: 1000, type: 'unknown' as const }],
      buttonSeat: 3,
      board: ['Ah', '7c', '2d'],
      actions: [c(3), c(1), k(2), b(1, 100), r(2, 155), c(3)],
    });
    const rep = replayHand(h);
    expect(rep.actions.every((a) => a.status === 'ok')).toBe(true);
    expect(rep.next?.seat).toBe(1);
    expect(rep.next?.canAggress).toBe(false);
    expect(rep.next?.toCall).toBe(55);
    const reraise = replayHand({ ...h, actions: [...h.actions, r(1, 400)] });
    expect(reraise.actions[6].message).toContain('not reopened');
  });

  it('a player who checked may raise a short all-in opening bet', () => {
    const h = hand({ ...cash, tableSize: 3 }, {
      seats: [{ seat: 1, name: '', stack: 1000, type: 'unknown' as const }, { seat: 2, name: '', stack: 8, type: 'unknown' as const }, { seat: 3, name: '', stack: 1000, type: 'unknown' as const }],
      buttonSeat: 3,
      board: ['Ah', '7c', '2d'],
      actions: [c(3), c(1), k(2), k(1), b(2, 3), c(3)],
    });
    const rep = replayHand(h);
    expect(rep.actions.every((a) => a.status === 'ok')).toBe(true);
    expect(rep.next?.seat).toBe(1);
    expect(rep.next?.canAggress).toBe(true);
    expect(rep.next?.minTo).toBe(8);
  });

  it('rejects a bet larger than the stack and accepts an all-in under the minimum', () => {
    const h = hand(cash, { actions: [r(3, 600)] });
    expect(replayHand(h).actions[0].message).toContain('Exceeds the stack');
    h.seats[2].stack = 8;
    const rep = replayHand({ ...h, actions: [r(3, 8)] });
    expect(rep.actions[0].status).toBe('ok');
    expect(rep.actions[0].allIn).toBe(true);
  });
});

describe('$2 hyper with big-blind ante', () => {
  it('posts the BB ante as dead money and counts it in the pot', () => {
    const rep = replayHand(hand(hyper, { actions: [f(3), f(4), r(5, 40)] }));
    expect(rep.frames[0].potTotal).toBe(10 + 20 + 20);
    const bb = rep.frames[0].state.seats.find((s) => s.seat === 2)!;
    expect(bb.stack).toBe(460);
    expect(rep.next?.seat).toBe(6);
    expect(rep.next?.toCall).toBe(40);
    expect(rep.next?.minTo).toBe(60);
  });

  it('a short big blind posts the blind before the ante', () => {
    const h = hand(hyper);
    h.seats[1].stack = 30;
    const rep = replayHand(h);
    const bb = rep.frames[0].state.seats.find((s) => s.seat === 2)!;
    expect(bb.street).toBe(20);
    expect(bb.ante).toBe(10);
    expect(bb.allIn).toBe(true);
    expect(rep.frames[0].potTotal).toBe(40);
  });

  it('per-player antes come before the blinds', () => {
    const rep = replayHand(hand({ ...hyper, blinds: { sb: 10, bb: 20, ante: 3, anteType: 'each' } }));
    expect(rep.frames[0].potTotal).toBe(18 + 30);
    expect(rep.frames[0].state.seats.find((s) => s.seat === 3)!.stack).toBe(497);
  });

  it('shove and call-off ends in a showdown with the correct pot', () => {
    const rep = replayHand(hand(hyper, { actions: [f(3), f(4), f(5), r(6, 500), f(1), c(2)], board: ['Ks', 'Qd', '3h', '9c', '2s'] }));
    expect(rep.status).toBe('complete');
    expect(rep.final?.phase).toBe('showdown');
    expect(rep.actions[5].added).toBe(460); // BB had 480 after ante, 20 already in
    expect(rep.frames.at(-1)?.potTotal).toBe(10 + 20 + 480 + 480);
    // BTN shoved 500 but BB could only call 480 total; 20 returned.
    expect(rep.final!.seats.find((s) => s.seat === 6)!.stack).toBe(20);
  });
});

describe('card validation', () => {
  it('flags duplicate and invalid cards', () => {
    const rep = replayHand(hand(cash, { holeCards: { 1: ['As', 'Kd'], 3: ['As', null] }, board: ['Zz'] }));
    expect(rep.issues.map((i) => i.message)).toEqual(
      expect.arrayContaining([expect.stringContaining('As appears twice'), expect.stringContaining('"Zz" is not a card')]),
    );
  });
});

describe('built-in presets in big-blind units (1 BB = 100)', () => {
  const cashBB = BUILT_IN_PRESETS.find((p) => p.id === 'builtin-cash')!.settings;
  const tourneyBB = BUILT_IN_PRESETS.find((p) => p.id === 'builtin-tournament')!.settings;

  it('$0.02/$0.05 cash: SB is 0.4 BB and a 3-bet pot is exact', () => {
    const rep = replayHand(hand(cashBB, { actions: [f(3), r(4, 250), f(5), r(6, 800), f(1), f(2), c(4)] }));
    expect(rep.frames[0].potTotal).toBe(140);
    expect(rep.actions[6].added).toBe(550);
    expect(rep.frames.at(-1)?.potTotal).toBe(40 + 100 + 800 + 800);
    expect(rep.final!.seats.find((s) => s.seat === 4)!.stack).toBe(9200);
  });

  it('tournament: 25 BB stacks with a 1 BB big-blind ante', () => {
    const rep = replayHand(hand(tourneyBB, { actions: [f(3), f(4), f(5), r(6, 2500)] }));
    expect(rep.frames[0].potTotal).toBe(250);
    expect(rep.next?.seat).toBe(1);
    expect(rep.next?.toCall).toBe(2450);
  });
});
