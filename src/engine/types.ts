/**
 * Core data types shared by the client, the server, and tests.
 *
 * Every hand is normalized to big blinds. Amounts are integer "units" of
 * 1/100 BB (so 2.5 BB = 250), which keeps arithmetic exact. Cash stakes and
 * tournament buy-ins are kept as labels so dollar values can be derived.
 */

export type Units = number;
/** Units per big blind: amounts are stored in hundredths of a big blind. */
export const UNITS_PER_BB = 100;
/** Two-character card code such as "As", "Td", "2c". */
export type Card = string;
/** A card slot that is explicitly unknown is `null`. */
export type MaybeCard = Card | null;

export type AnteType = 'none' | 'bb' | 'each';
export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface CashStakes {
  /** Small blind in cents. */
  sb: number;
  /** Big blind in cents. */
  bb: number;
}

export interface CashGameInfo {
  type: 'cash';
  /** The stakes played, e.g. $0.02/$0.05. The hand itself is recorded in BB. */
  stakes: CashStakes;
}

export interface TournamentInfo {
  type: 'tournament';
  /** Buy-in in cents (e.g. 200 = $2). */
  buyIn: number;
  format: 'hyper' | 'other';
  /** Optional tournament name, e.g. "Daily Hyper $2". */
  name: string;
  /** Blind level number, if known. */
  level: number | null;
  /** Players left in the tournament, if known. */
  playersRemaining: number | null;
}

export type GameInfo = CashGameInfo | TournamentInfo;

/** All amounts in units (1/100 BB); `bb` is always UNITS_PER_BB. */
export interface Blinds {
  sb: Units;
  bb: Units;
  /**
   * For anteType 'bb': the single ante the big blind posts for the table.
   * For anteType 'each': the ante every dealt-in player posts.
   */
  ante: Units;
  anteType: AnteType;
}

export interface GameSettings {
  game: GameInfo;
  /** Players dealt in, 2–10. */
  tableSize: number;
  blinds: Blinds;
  /** Starting stack (units) used to pre-fill seats; null means leave seats unknown. */
  defaultStack: Units | null;
}

export interface Preset {
  id: string;
  name: string;
  builtIn: boolean;
  settings: GameSettings;
}

export interface SeatSetup {
  /** Seat number 1..tableSize, clockwise. */
  seat: number;
  name: string;
  /** Starting stack before antes and blinds; null = explicitly unknown. */
  stack: Units | null;
}

export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise';

export interface HandAction {
  seat: number;
  type: ActionType;
  /**
   * For bet and raise: the player's total commitment on this street after the
   * action ("raise to"). Calls and all-ins are derived from the stacks.
   */
  to?: Units;
}

export type HandOrigin =
  | { kind: 'real' }
  | { kind: 'practice'; sourceHandId: string; sourceActionIndex: number };

export interface HandRecord {
  id: string;
  /** 1: amounts in cents/chips. 2: amounts in 1/100 BB. */
  formatVersion: 2;
  origin: HandOrigin;
  createdAt: string;
  updatedAt: string;
  /** ISO date (yyyy-mm-dd) the hand was played, if known. */
  playedAt: string | null;
  label: string;
  notes: string;
  settings: GameSettings;
  buttonSeat: number;
  heroSeat: number;
  seats: SeatSetup[];
  /** Keyed by seat number. A missing seat means its cards are unknown. */
  holeCards: Record<string, [MaybeCard, MaybeCard]>;
  /** Board cards dealt so far; `null` entries are dealt but unknown. */
  board: MaybeCard[];
  actions: HandAction[];
  /**
   * Index into `actions` where the hero faces the decision the player wants
   * to study. The action at that index (if any) is what the hero did.
   */
  decisionPoint: number | null;
}
