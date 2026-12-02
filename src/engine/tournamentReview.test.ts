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
    preflop: [{ handId: 'winning' }], postflop: [{ handId: 'worst', chipEv: -4 }, { handId: 'negative', chipEv: -2 }] });
});
