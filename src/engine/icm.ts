/**
 * Malmuth–Harville expected payout. Each finishing position is awarded with
 * probability proportional to the stack among players still in the recursion.
 * Supports a single player busting on the modeled hand.
 */
export function icmEquity(stacks: readonly number[], payouts: readonly number[], hero: number): number {
  const busted = stacks.findIndex((stack) => stack === 0);
  if (hero === busted) return payouts[stacks.length - 1];

  const memo = new Map<number, number>();
  function expected(remaining: number, place: number): number {
    const cached = memo.get(remaining);
    if (cached !== undefined) return cached;
    let total = 0;
    let value = 0;
    for (let seat = 0; seat < stacks.length; seat++) {
      if (!(remaining & (1 << seat))) continue;
      const later = seat === hero ? payouts[place] : expected(remaining ^ (1 << seat), place + 1);
      total += stacks[seat];
      value += stacks[seat] * later;
    }
    const equity = value / total;
    memo.set(remaining, equity);
    return equity;
  }

  const all = (1 << stacks.length) - 1;
  return expected(busted === -1 ? all : all ^ (1 << busted), 0);
}
