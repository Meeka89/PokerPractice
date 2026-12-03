import { expect, it } from 'vitest';
import { tournamentBankroll } from './tournamentBankroll.ts';

it('totals prizes and finished ROI while reserving active buy-ins', () => {
  const totals = tournamentBankroll([
    { buyIn: 200, finish: { place: 1, prize: 800, tied: 1 } },
    { buyIn: 200, finish: { place: 4, prize: 0, tied: 1 } },
    { buyIn: 0, finish: { place: 3, prize: 0, tied: 1 } },
    { buyIn: 300, finish: null },
    { buyIn: 500, finish: null, entryStatus: 'waiting' },
    { buyIn: 200, finish: null, entryStatus: 'missed' },
  ], { opening: 10000, targetBuyIns: 40 });
  expect(totals).toMatchObject({ balance: 10100n, roi: 1, profit: 400n, spent: 700n,
    prizes: 800n, active: 1, activeBuyIns: 300n, finished: 3, cashed: 1 });
});

it('leaves ROI unavailable when completed entries were free and accounts for their prizes', () => {
  expect(tournamentBankroll([{ buyIn: 0, finish: { place: 1, prize: 400, tied: 1 } }],
    { opening: 0, targetBuyIns: null })).toMatchObject({ balance: 400n, profit: 400n, roi: null, cashed: 1 });
  expect(tournamentBankroll([{ buyIn: 200, finish: null }], { opening: null, targetBuyIns: null }).balance).toBeNull();
});
