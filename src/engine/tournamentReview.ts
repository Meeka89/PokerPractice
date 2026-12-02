import type { HandRecord, PracticeDecisionReview } from './types.ts';

export type TournamentHandSelection = 'won' | 'lost';

export interface TournamentReviewHand {
  id: string;
  number: number;
  net: number;
  record: HandRecord | null;
}

interface ReviewEntry {
  handId: string;
  handNumber: number;
  review: PracticeDecisionReview;
}

export interface TournamentReview {
  won: number;
  lost: number;
  missing: number;
  preflop: ReviewEntry[];
  postflop: (ReviewEntry & { chipEv: number })[];
}

export function reviewTournamentHands(hands: TournamentReviewHand[]): TournamentReview {
  const result: TournamentReview = { won: 0, lost: 0, missing: 0, preflop: [], postflop: [] };
  for (const { id, number, net, record } of hands) {
    if (!record) { result.missing++; continue; }
    if (net > 0) result.won++;
    if (net < 0) result.lost++;
    for (const review of record.decisionReviews ?? []) {
      const action = record.actions[review.actionIndex];
      if (!action || action.seat !== record.heroSeat) continue;
      const entry = { handId: id, handNumber: number, review };
      if (review.kind === 'chart' && review.frequency === 0) result.preflop.push(entry);
      if (review.kind === 'postflop' && action.type === 'call') {
        // Earlier saved decisions recorded this estimate in the facts displayed in replay.
        const fact = review.facts?.find(({ label }) => label === 'Modeled call EV vs fold');
        const amount = fact && /^≈?(-\d+(?:\.\d+)?) BB before rake$/.exec(fact.value)?.[1];
        if (amount && Number(amount) < 0) result.postflop.push({ ...entry, chipEv: Number(amount) });
      }
    }
  }
  result.preflop.reverse();
  result.postflop.sort((a, b) => a.chipEv - b.chipEv || b.handNumber - a.handNumber);
  return result;
}
