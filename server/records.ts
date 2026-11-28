import { CURRENT_FORMAT_VERSION } from '../src/engine/hand.ts';
import type { DrillResultInput } from '../src/engine/attempts.ts';
import { isCard } from '../src/engine/cards.ts';
import { validateChart, type Chart } from '../src/engine/charts.ts';
import { UNITS_PER_BB, type GameSettings, type HandRecord } from '../src/engine/types.ts';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const integer = (v: unknown) => Number.isSafeInteger(v);
const optionalInteger = (v: unknown) => v === null || integer(v);
const optionalText = (v: unknown) => v === null || typeof v === 'string';

export function isSettings(value: unknown): value is GameSettings {
  if (!object(value) || !object(value.game) || !object(value.blinds)) return false;
  const { game, blinds } = value;
  if (!integer(value.tableSize) || Number(value.tableSize) < 2 || Number(value.tableSize) > 10 ||
      !optionalInteger(value.defaultStack) || !integer(blinds.sb) || blinds.bb !== UNITS_PER_BB ||
      !integer(blinds.ante) || typeof blinds.anteType !== 'string' || !['none', 'each', 'bb'].includes(blinds.anteType)) return false;
  if (game.type === 'cash') return object(game.stakes) && integer(game.stakes.sb) && integer(game.stakes.bb);
  return game.type === 'tournament' && integer(game.buyIn) && typeof game.name === 'string' &&
    (game.format === 'hyper' || game.format === 'other') && optionalInteger(game.level) && optionalInteger(game.playersRemaining);
}

// Invalid poker sequences are editable drafts. Validate their document shape before persistence.
export function isHand(value: unknown): value is HandRecord {
  if (!object(value) || value.formatVersion !== CURRENT_FORMAT_VERSION || !isSettings(value.settings)) return false;
  const origin = value.origin;
  if (!object(origin) || !(origin.kind === 'real' || (origin.kind === 'practice' &&
      typeof origin.sourceHandId === 'string' && integer(origin.sourceActionIndex)))) return false;
  return typeof value.id === 'string' && typeof value.label === 'string' && typeof value.notes === 'string' &&
    typeof value.createdAt === 'string' && typeof value.updatedAt === 'string' && optionalText(value.playedAt) &&
    integer(value.buttonSeat) && integer(value.heroSeat) && optionalInteger(value.decisionPoint) &&
    Array.isArray(value.seats) && value.seats.every(s => object(s) && integer(s.seat) && typeof s.name === 'string' && optionalInteger(s.stack)) &&
    object(value.holeCards) && Object.values(value.holeCards).every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(optionalText)) &&
    Array.isArray(value.board) && value.board.every(optionalText) &&
    Array.isArray(value.actions) && value.actions.every(a => object(a) && integer(a.seat) &&
      typeof a.type === 'string' && ['fold', 'check', 'call', 'bet', 'raise'].includes(a.type) && (a.to === undefined || integer(a.to)));
}

const SPOT_KEYS = ['gameType', 'tableSize', 'heroPosition', 'scenario', 'villainPosition', 'depth', 'openTo', 'threeBetTo'];

/** Shape check plus the engine's chart rules (frequencies sum to 100, legal sizes, positions). */
export function chartProblems(value: unknown): string[] {
  if (!object(value) || value.formatVersion !== 1 || typeof value.id !== 'string' || typeof value.name !== 'string' ||
      typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return ['Body is not a chart record'];
  const { spot, provenance, options, frequencies } = value;
  if (!object(spot) || !SPOT_KEYS.every((k) => k in spot) || typeof spot.heroPosition !== 'string' ||
      !(spot.villainPosition === null || typeof spot.villainPosition === 'string') || !['open', 'vs-open', 'vs-3bet'].includes(spot.scenario as string) ||
      !integer(spot.tableSize) || !integer(spot.depth) || !optionalInteger(spot.openTo) || !optionalInteger(spot.threeBetTo)) return ['The chart spot is malformed'];
  if (!object(provenance) || !['starter', 'custom'].includes(provenance.kind as string) || typeof provenance.note !== 'string') return ['The chart provenance is malformed'];
  if (!Array.isArray(options) || !options.every((o) => object(o) && typeof o.key === 'string' && ['fold', 'call', 'raise'].includes(o.kind as string) && optionalInteger(o.to))) {
    return ['The chart actions are malformed'];
  }
  if (!object(frequencies) || !Object.values(frequencies).every((f) => object(f) && Object.values(f).every(integer))) return ['The chart frequencies are malformed'];
  return validateChart(value as unknown as Chart);
}

export function isDrillInput(value: unknown): value is DrillResultInput {
  if (!object(value) || typeof value.chartId !== 'string' || !integer(value.chartRevision)) return false;
  const { cards, action } = value;
  return Array.isArray(cards) && cards.length === 2 && cards.every(isCard) && cards[0] !== cards[1] &&
    object(action) && ['fold', 'call', 'raise'].includes(action.kind as string) &&
    (action.kind === 'raise' ? integer(action.to) && Number(action.to) > 0 : action.to === null) &&
    optionalInteger(value.seed) && ['all', 'mixed', 'selected', 'retry'].includes(value.dealMode as string) && optionalText(value.retryOf);
}
