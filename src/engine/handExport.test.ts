import { expect, it } from 'vitest';
import { exportHandForReview } from './handExport.ts';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';

it('exports the recorded decisions and missing information in a readable review prompt', () => {
  const hand = newHand(BUILT_IN_PRESETS[1].settings, 'tracked-hyper', '2026-11-28T00:00:00Z');
  hand.label = 'Bubble spot';
  hand.heroSeat = 6;
  hand.holeCards = { 6: ['Ah', 'Jd'], 5: ['Ks', null] };
  hand.seats[4].name = 'Opponent 1';
  hand.seats[4].type = 'rookie';
  hand.seats[3].stack = null;
  hand.notes = 'I considered a 3-bet.';
  if (hand.settings.game.type === 'tournament') {
    hand.settings.game.level = 5;
    hand.settings.game.playersRemaining = 14;
  }
  hand.actions = [{ seat: 3, type: 'fold' }, { seat: 4, type: 'fold' }, { seat: 5, type: 'raise', to: 200 }, { seat: 6, type: 'call' }];
  hand.decisionPoint = 3;
  const text = exportHandForReview(hand);
  for (const fragment of [
    'Bubble spot', 'Tournament $2.00 hyper', 'BB ante 1 BB', 'level 5 · players remaining 14',
    'Hero BTN (seat 6)', 'Opponent 1 · rookie · 25 BB · K♠ ??', 'stack unknown', 'A♥ J♦',
    '[Marked hero decision] BTN (seat 6) calls 2 BB (pot before 4.5 BB, 2 BB to call)',
    'The rest of the hand was not recorded.', hand.notes,
  ]) expect(text).toContain(fragment);
});
