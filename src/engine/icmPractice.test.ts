import { describe, expect, it } from 'vitest';
import { countRunouts } from './allInEquity.ts';
import { icmEquity } from './icm.ts';
import { FINAL_TABLE_PRACTICE, ICM_POSITIONS, SMALL_BLIND_PRACTICE, randomIcmSpot, reviewIcmSpot } from './icmPractice.ts';
import { cardsToClass } from './range.ts';

const hero = ICM_POSITIONS.indexOf('BB');
const button = ICM_POSITIONS.indexOf('BTN');

describe('independent chip model', () => {
  it('uses each stack share at every remaining finishing place', () => {
    expect(icmEquity([100, 200, 300], [600, 300, 0], 0)).toBeCloseTo(175);
    expect(icmEquity([100, 100, 100], [600, 300, 0], 0)).toBeCloseTo(300);
    expect(icmEquity([100, 200, 300], [600, 0, 0], 0)).toBeCloseTo(100);
  });

  it('awards the eliminated player last place and distributes only the remaining prizes', () => {
    expect(icmEquity([100, 200, 0], [600, 300, 150], 2)).toBe(150);
    expect(icmEquity([100, 200, 0], [600, 300, 150], 0)).toBeCloseTo(400);
  });
});

describe('small-blind shove or fold', () => {
  const sb = ICM_POSITIONS.indexOf('SB');
  const bb = ICM_POSITIONS.indexOf('BB');
  const setup = SMALL_BLIND_PRACTICE;

  it('counts unblocked combinations and mixed frequencies for the big-blind response', () => {
    const { review } = reviewIcmSpot({ ...setup, hero: ['As', 'Ad'], range: 'AA:50, AKs:25' });
    // One AA combo at 50%, and two AKs combos at 25%.
    expect(review).toMatchObject({ mode: 'shove', foldFrequency: 1 - 1 / 1225 });
    expect(review!.outcomes.slice(2).reduce((sum, outcome) => sum + outcome.chance!, 0)).toBeCloseTo(1 / 1225, 10);
  });

  it('separates fold equity and showdown contributions in both units', () => {
    const { review } = reviewIcmSpot(setup);
    const { chip, prize, outcomes } = review!;
    expect(chip).toMatchObject({ fold: -50 });
    expect(chip.difference).toBeGreaterThan(chip.margin);
    expect(prize!.difference).toBeLessThan(-prize!.margin);
    for (const comparison of [chip, prize!]) {
      if (!('shove' in comparison)) throw new Error('Expected a shove comparison');
      expect(comparison.foldContribution).toBeGreaterThan(0);
      expect(comparison.callContribution).toBeLessThan(0);
      expect(comparison.difference).toBeCloseTo(comparison.foldContribution + comparison.callContribution);
    }
    const loss = outcomes.find((outcome) => outcome.name === 'Shove and lose')!;
    expect(loss.stacks[sb]).toBe(0);
    expect(loss.payout).toBe(setup.payouts[6]);

    const pool = setup.payouts.reduce<number>((sum, payout) => sum + payout!, 0);
    const winnerTakesAll = reviewIcmSpot({ ...setup, payouts: [pool, 0, 0, 0, 0, 0, 0] }).review!;
    expect(winnerTakesAll.chip).toEqual(chip);
    expect(winnerTakesAll.prize!.difference).toBeGreaterThan(winnerTakesAll.prize!.margin);
  });

  it('returns the uncalled raise when the big blind always folds', () => {
    const { review } = reviewIcmSpot({ ...setup, range: 'none' });
    expect(review).toMatchObject({
      mode: 'shove', raiseTo: 1200, foldFrequency: 1,
      chip: { fold: -50, shove: 200, difference: 250, foldContribution: 250, callContribution: 0, margin: 0 },
    });
    expect(review!.outcomes.map((row) => row.chance)).toEqual([null, 1, 0, 0, 0]);
  });

  it('caps the always-called shove against a shorter big blind and settles an odd-chip tie', () => {
    const stacks = [...setup.stacks];
    stacks[bb] = 800;
    const blinds = { ...setup.blinds, anteType: 'each' as const, ante: 1 };
    const { review } = reviewIcmSpot({ ...setup, stacks, blinds, range: 'all' });
    expect(review).toMatchObject({ mode: 'shove', raiseTo: 1199, foldFrequency: 0, pot: 1605, chip: { foldContribution: 0 } });
    expect(review!.outcomes[2].stacks[bb]).toBe(0);
    expect(review!.outcomes[3].stacks[sb]).toBe(400);
    expect(review!.outcomes[4].stacks[sb]).toBe(1203);
    expect(review!.outcomes[4].stacks[bb]).toBe(802);
    const chipTotal = stacks.reduce<number>((sum, value) => sum + value!, 0);
    for (const outcome of review!.outcomes) expect(outcome.stacks.reduce((sum, value) => sum + value, 0)).toBe(chipTotal);
  });

  it('keeps missing payouts pending and needs a calling range and a legal decision', () => {
    const { review } = reviewIcmSpot({ ...setup, range: 'none', payouts: setup.payouts.map(() => null) });
    expect(review!.prize).toBeNull();
    expect(review!.chip.difference).toBe(250);
    expect(reviewIcmSpot({ ...setup, range: '' }).error).toContain('calling range');
    expect(reviewIcmSpot({ ...setup, blinds: { ...setup.blinds, sb: 100 } }).review).toBeNull();
    expect(reviewIcmSpot({ ...setup, stacks: setup.stacks.map((stack, i) => i === bb ? 200 : stack) }).review).toBeNull();
  });

  it('deals unequal shallow blind stacks that work with the chosen ante', () => {
    const blinds = { ...setup.blinds, anteType: 'each' as const, ante: 125 };
    const deals = Array.from({ length: 24 }, (_, seed) => randomIcmSpot(blinds, seed, 'shove')!);
    for (const { stacks } of deals) {
      expect(stacks[sb] - blinds.ante).toBeGreaterThanOrEqual(500);
      expect(stacks[bb] - blinds.ante).toBeLessThanOrEqual(1500);
    }
    expect(deals.some(({ stacks }) => stacks[sb] > stacks[bb])).toBe(true);
    expect(deals.some(({ stacks }) => stacks[sb] < stacks[bb])).toBe(true);
    expect(reviewIcmSpot({ ...setup, ...deals[0], blinds, range: 'none' }).review?.mode).toBe('shove');
  });
});

describe('final-table shove practice', () => {
  it('deals reproducible spots with varied stacks and playable hands', () => {
    const { blinds } = FINAL_TABLE_PRACTICE;
    const deals = Array.from({ length: 24 }, (_, seed) => randomIcmSpot(blinds, seed)!);
    expect(deals[0]).toEqual(randomIcmSpot(blinds, 0));
    expect(new Set(deals.map((deal) => deal.stacks.join(', '))).size).toBe(deals.length);
    expect(new Set(deals.map((deal) => cardsToClass(...deal.hero))).size).toBeGreaterThan(10);
    for (const { stacks, hero: cards } of deals) {
      expect(cards[0]).not.toBe(cards[1]);
      expect(cardsToClass(...cards)).not.toMatch(/^(?:[2-9][2-9][so]|T[2-8][so])$/);
      expect(stacks.filter((_, i) => i !== hero && i !== button).some((stack) => stack <= 500)).toBe(true);
    }
  });

  it('deals legal all-in decisions with custom antes and blinds', () => {
    const { blinds } = FINAL_TABLE_PRACTICE;
    for (const editedBlinds of [
      blinds,
      { ...blinds, anteType: 'each' as const, ante: 575, sb: 65 },
      { ...blinds, anteType: 'none' as const, ante: 0, sb: 100 },
    ]) {
      const deal = randomIcmSpot(editedBlinds, 1)!;
      const result = reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, ...deal, blinds: editedBlinds });
      expect(result.error).toBeNull();
      expect(result.review!.price).toBeGreaterThan(0);
    }
    expect(randomIcmSpot({ ...blinds, sb: 101 }, 1)).toBeNull();
    expect(randomIcmSpot({ ...blinds, ante: Number.MAX_SAFE_INTEGER }, 1)).toBeNull();
  });

  it('keeps chip EV fixed and flips the payout choice when only payouts change', () => {
    const input = FINAL_TABLE_PRACTICE;
    const finalTable = reviewIcmSpot(input).review!;
    const pool = input.payouts.reduce<number>((sum, payout) => sum + payout!, 0);
    const winnerTakesAll = reviewIcmSpot({ ...input, payouts: [pool, 0, 0, 0, 0, 0, 0] }).review!;

    expect(finalTable.chip.difference).toBeGreaterThan(finalTable.chip.margin);
    expect(finalTable.prize!.difference).toBeLessThan(-finalTable.prize!.margin);
    expect(winnerTakesAll.chip).toEqual(finalTable.chip);
    expect(winnerTakesAll.prize!.difference).toBeGreaterThan(winnerTakesAll.prize!.margin);
    expect(winnerTakesAll.outcomes.map((outcome) => outcome.stacks)).toEqual(finalTable.outcomes.map((outcome) => outcome.stacks));
  });

  it('uses the capped call, returns the overbet and assigns the odd split chip', () => {
    const input = { ...FINAL_TABLE_PRACTICE, blinds: { ...FINAL_TABLE_PRACTICE.blinds, sb: 51 } };
    const review = reviewIcmSpot(input).review!;
    const [fold, win, lose, tie] = review.outcomes;

    expect(review.price).toBe(1000);
    expect(review.pot).toBe(2351);
    expect(review.chip.fold).toBe(-200);
    expect(fold.stacks[hero]).toBe(1000);
    expect(win.stacks[hero]).toBe(2351);
    expect(win.stacks[button]).toBe(900);
    expect(lose.stacks[hero]).toBe(0);
    expect(lose.payout).toBe(input.payouts[6]);
    expect(tie.stacks[hero]).toBe(1176);
    expect(tie.stacks[button]).toBe(2075);
    for (const outcome of review.outcomes) {
      expect(outcome.stacks.reduce((sum, value) => sum + value, 0)).toBe(8500);
    }
  });

  it('settles the button bust when covered and includes per-player antes', () => {
    const stacks = [...FINAL_TABLE_PRACTICE.stacks];
    stacks[button] = 800;
    const review = reviewIcmSpot({
      ...FINAL_TABLE_PRACTICE, stacks, blinds: { sb: 50, bb: 100, ante: 10, anteType: 'each' },
    }).review!;
    expect(review.price).toBe(690);
    expect(review.pot).toBe(1700);
    expect(review.outcomes[1].stacks[button]).toBe(0);
    expect(review.outcomes[2].stacks[hero]).toBe(400);
  });

  it('keeps missing prizes pending and requires all seven stacks and two distinct cards', () => {
    const missingPrize = reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, payouts: [15000, 10000, 6500, 4500, 3000, 2000, null] }).review!;
    expect(missingPrize.prize).toBeNull();
    expect(missingPrize.payoutIssue).toContain('Enter every payout');
    expect(missingPrize.chip).toEqual(reviewIcmSpot(FINAL_TABLE_PRACTICE).review!.chip);
    const invalidOrder = reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, payouts: [1, 2, 0, 0, 0, 0, 0] }).review!;
    expect(invalidOrder.payoutIssue).toContain('descend');
    expect(reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, stacks: [null, 900, 400, 1400, 2000, 200, 1200] }).review).toBeNull();
    expect(reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, hero: ['As', 'As'] }).review).toBeNull();
    expect(reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, range: '' }).review).toBeNull();
  });

  it('estimates the only unblocked AA combo within sampling error of exact runouts', () => {
    const exact = countRunouts({ hero: ['As', 'Ad'], opponent: ['Ah', 'Ac'], board: [] });
    const review = reviewIcmSpot({ ...FINAL_TABLE_PRACTICE, hero: ['As', 'Ad'], range: 'AA' }).review!;
    const [, win, lose, tie] = review.outcomes;
    expect(Math.abs(win.chance! - exact.wins / exact.boards)).toBeLessThan(0.004);
    expect(Math.abs(tie.chance! - exact.ties / exact.boards)).toBeLessThan(0.004);
    expect(win.chance! + lose.chance! + tie.chance!).toBeCloseTo(1);
  });
});
