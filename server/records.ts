import { CURRENT_FORMAT_VERSION } from '../src/engine/hand.ts';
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
