import { expect, it } from 'vitest';
import { BUILT_IN_PRESETS, newHand } from './hand.ts';
import { reviewTournamentHands } from './tournamentReview.ts';
import type { PracticeDecisionReview } from './types.ts';

const chart: PracticeDecisionReview = {
  actionIndex: 0, street: 'preflop', chosen: 'Call', kind: 'chart', frequency: 0,
  alternatives: [{ label: 'Fold', frequency: 100 }], reference: 'Chart revision 1', explanation: 'Call has zero chart support.',
};

it('selects departures and modeled losing calls independently of whether the hand won', () => {
  const winning = newHand(BUILT_IN_PRESETS[1].settings, 'winning');
  winning.actions = [{ seat: 1, type: 'call' }];
  winning.decisionReviews = [chart];
  const losing = { ...winning, id: 'losing', decisionReviews: [{ ...chart, frequency: 50 }] };
  const call = (id: string, ev: number, number: number) => ({ id, number, net: 100, record: { ...winning, id,
    decisionReviews: [{ ...chart, kind: 'postflop' as const, street: 'turn' as const, frequency: null,
      facts: [{ label: 'Modeled call EV vs fold', value: `${ev} BB before rake` }] }],
  } });
  const report = reviewTournamentHands([
    { id: winning.id, number: 1, net: 500, record: winning },
    { id: losing.id, number: 2, net: -500, record: losing },
    call('negative', -2, 3), call('worst', -4, 4), call('positive', 2, 5),
    { id: 'missing', number: 6, net: -50, record: null },
  ]);
  expect(report).toMatchObject({ won: 4, lost: 1, missing: 1,
    losses: [{ handId: 'losing', net: -500 }],
    preflop: [{ handId: 'winning' }], postflop: [{ handId: 'worst', chipEv: -4 }, { handId: 'negative', chipEv: -2 }] });
});

it('ranks losing replays by chip loss and keeps each hand’s blind and table context', () => {
  const early = newHand(BUILT_IN_PRESETS[1].settings, 'early');
  early.holeCards[early.heroSeat] = ['As', 'Ad'];
  const late = { ...newHand(BUILT_IN_PRESETS[1].settings, 'late'),
    origin: { kind: 'simulated' as const, start: { kind: 'tournament' as const, tournamentId: 'field', handNumber: 8, tableNumber: 2 },
      seed: 3, opponents: [], firstHeroAction: null },
  };
  if (late.settings.game.type !== 'tournament') throw new Error('Expected tournament settings');
  late.settings.game.level = 4;
  late.settings.blinds.bb = 300;
  const report = reviewTournamentHands([
    { id: early.id, number: 1, net: -600, record: early },
    { id: 'push', number: 2, net: 0, record: early },
    { id: 'won', number: 7, net: 300, record: late },
    { id: late.id, number: 8, net: -900, record: late },
    { id: 'tie', number: 9, net: -900, record: late },
    { id: 'missing', number: 10, net: -1200, record: null },
  ]);
  expect(report.lost).toBe(3);
  expect(report.losses).toMatchObject([
    { handId: 'late', net: -900, bigBlind: 300, level: 4, tableNumber: 2, heroCards: null },
    { handId: 'tie', net: -900, bigBlind: 300 },
    { handId: 'early', net: -600, bigBlind: 100, heroCards: ['As', 'Ad'] },
  ]);
});
