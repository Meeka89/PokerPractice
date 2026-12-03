import type { VacantPositions } from './types.ts';

/** Position names for seats after the big blind, by how many there are. */
const EARLY_NAMES: Record<number, string[]> = {
  0: [],
  1: ['CO'],
  2: ['HJ', 'CO'],
  3: ['UTG', 'HJ', 'CO'],
  4: ['UTG', 'LJ', 'HJ', 'CO'],
  5: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO'],
  6: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO'],
  7: ['UTG', 'UTG+1', 'UTG+2', 'UTG+3', 'LJ', 'HJ', 'CO'],
};

/** Seat that is `steps` seats clockwise of `seat` (seats are 1..size). */
export function seatAfter(seat: number, steps: number, size: number): number {
  return ((((seat - 1 + steps) % size) + size) % size) + 1;
}

export function sbSeat(buttonSeat: number, size: number): number {
  return size === 2 ? buttonSeat : seatAfter(buttonSeat, 1, size);
}

export function bbSeat(buttonSeat: number, size: number, vacant?: VacantPositions): number {
  return seatAfter(buttonSeat, size === 2 || vacant?.deadSmallBlind ? 1 : 2, size);
}

/** Maps every seat to its position name for this button. */
export function positionNames(buttonSeat: number, size: number, vacant?: VacantPositions): Record<number, string> {
  if (vacant?.deadButton || vacant?.deadSmallBlind) {
    const fullSize = size + Number(vacant.deadButton) + Number(vacant.deadSmallBlind);
    const full = positionNames(fullSize, fullSize);
    const order = [full[fullSize], ...Array.from({ length: fullSize - 1 }, (_, i) => full[i + 1])]
      .filter((name) => !(name === 'BTN' && vacant.deadButton) && !(name === 'SB' && vacant.deadSmallBlind));
    // For a dead button, buttonSeat is the last occupied seat before the button.
    return Object.fromEntries(order.map((name, i) => [seatAfter(buttonSeat, i + Number(vacant.deadButton), size), name]));
  }
  const names: Record<number, string> = {};
  if (size === 2) {
    names[buttonSeat] = 'BTN/SB';
    names[seatAfter(buttonSeat, 1, size)] = 'BB';
    return names;
  }
  names[buttonSeat] = 'BTN';
  names[seatAfter(buttonSeat, 1, size)] = 'SB';
  names[seatAfter(buttonSeat, 2, size)] = 'BB';
  const early = EARLY_NAMES[size - 3] ?? [];
  early.forEach((name, i) => {
    names[seatAfter(buttonSeat, 3 + i, size)] = name;
  });
  return names;
}

/** Position names in preflop acting order (first to act first). */
export function preflopOrder(size: number): string[] {
  const button = size;
  const names = positionNames(button, size);
  const first = size === 2 ? button : seatAfter(button, 3, size);
  return Array.from({ length: size }, (_, i) => names[seatAfter(first, i, size)]);
}
