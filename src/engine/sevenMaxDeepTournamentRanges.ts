export const SEVEN_MAX_DEEP_DEPTHS = [35, 50, 100] as const;
export type SevenMaxDeepDepth = typeof SEVEN_MAX_DEEP_DEPTHS[number];
type Position = 'UTG' | 'LJ' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';
type Opening = [position: Exclude<Position, 'BB'>, size: number, raises: string];

// Original mixed ranges calibrated to the published seven-handed benchmarks.
export const SEVEN_MAX_DEEP_OPENS: Record<SevenMaxDeepDepth, Opening[]> = {
  35: [
    ['UTG', 2, '55+, 44:50, A5s+, A4s-A2s:50, K9s+, K8s:50, Q9s+, J9s+, T9s, 98s, 87s:50, ATo+, KJo+, KTo:50, QJo, QTo:50'],
    ['LJ', 2, '44+, 33-22:50, A2s+, K8s+, K7s:50, Q9s+, Q8s:50, J9s+, T8s+, 98s, 87s, 76s:50, A9o+, KTo+, QTo+, JTo:25'],
    ['HJ', 2, '33+, 22:50, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s:50, A8o+, A7o:50, K9o+, QTo+, Q9o:50, JTo, T9o:25'],
    ['CO', 2, '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s:75, A6o+, A5o-A4o:50, A3o-A2o:25, K9o+, K8o:50, QTo+, Q9o:75, JTo, J9o:50, T9o, 98o:50'],
    ['BTN', 2.1, '22+, A2s+, K2s+, Q2s+, J3s+, T6s+, T5s:50, 95s+, 94s:50, 84s+, 74s+, 64s+, 53s+, 43s, A2o+, K5o+, K4o:50, Q8o+, Q7o:50, J8o+, T9o, T8o:50, 98o:75, 97o:25, 87o:50'],
    ['SB', 3, 'QQ+:75, JJ-88, 77-22:50, AKs-AQs:75, AJs-A6s, A5s-A2s:75, AKo-AQo:75, AJo-A8o, A7o-A4o:75, A3o-A2o:50, KTs+, K9s-K7s:50, K5s-K3s:50, KTo+, K9o:50, QTs+, Q9s-Q7s:50, QTo+, Q9o:50, JTs, J9s-J8s:50, JTo, T9s:75, T8s:50, 98s:75, 87s:50, 76s:50, 65s:50, 54s:50'],
  ],
  50: [
    ['UTG', 2, '55+, 44:50, A5s+, A4s-A3s:50, K9s+, Q9s+, J9s+, T9s, 98s, 87s:50, ATo+, KJo+, KTo:50, QJo, QTo:50'],
    ['LJ', 2, '44+, 33-22:50, A2s+, K7s+, Q9s+, Q8s:50, J9s+, T8s+, 98s, 87s, 76s:50, A9o+, KTo+, QTo+, JTo:50'],
    ['HJ', 2, '22+, A2s+, K5s+, Q8s+, Q7s:50, J8s+, T8s+, 97s+, 87s, 76s, 65s:50, A8o+, A7o:50, K9o+, QTo+, Q9o:50, JTo, T9o:50'],
    ['CO', 2.1, '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A6o+, A5o-A4o:50, A3o-A2o:50, K9o+, K8o:50, QTo+, Q9o:75, JTo, J9o:50, T9o, 98o:50'],
    ['BTN', 2.3, '22+, A2s+, K2s+, Q2s+, J3s+, T6s+, T5s:50, 95s+, 94s:50, 84s+, 74s+, 64s+, 53s+, 43s, A2o+, K5o+, K4o:50, Q8o+, Q7o:50, J8o+, T9o, T8o:50, 98o:50, 87o:50'],
    ['SB', 3.5, 'QQ+:75, JJ-66, 55-22:50, AKs-AQs:75, AJs-A6s, A5s-A2s:75, AKo-AQo:75, AJo-A8o, A7o-A4o:75, A3o-A2o:50, KTs+, K9s-K7s:50, K5s-K3s:50, KTo+, K9o:50, QTs+, Q9s-Q7s:50, QTo+, Q9o:50, JTs, J9s-J8s:50, JTo, T9s:75, T8s:50, 98s:75, 87s:50, 76s:50, 65s:50, 54s:50'],
  ],
  100: [
    ['UTG', 2.1, '44+, 33-22:25, A5s+, A4s-A2s:50, K8s+, Q9s+, Q8s:50, J9s+, T8s+, 98s, 87s:50, ATo+, A9o:25, KJo+, KTo:50, QJo, QTo:50'],
    ['LJ', 2.1, '33+, 22:50, A2s+, K7s+, K6s:50, Q8s+, J8s+, T8s+, 98s, 87s, 76s, 65s:50, A9o+, KTo+, QTo+, JTo:75'],
    ['HJ', 2.1, '22+, A2s+, K4s+, Q7s+, J8s+, J7s:50, T8s+, 97s+, 86s+, 76s, 65s, 54s:50, A8o+, A7o:50, K9o+, QTo+, Q9o:50, JTo, T9o:50'],
    ['CO', 2.2, '22+, A2s+, K2s+, Q4s+, J6s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, 43s:50, A5o+, A4o-A3o:50, K9o+, K8o:50, QTo+, Q9o:50, JTo, J9o:50, T9o, 98o:50'],
    ['BTN', 2.5, '22+, A2s+, K2s+, Q2s+, J3s+, T4s+, 94s+, 84s+, 74s+, 64s+, 54s, 53s:50, 43s, A2o+, K4o+, Q7o+, Q6o:50, J8o+, J7o:50, T8o+, T7o:50, 97o+, 96o:50, 87o, 86o:50, 76o:50, 65o:50'],
    ['SB', 3.5, 'QQ+:75, JJ-55, 44-22:50, AKs-AQs:75, AJs-A6s, A5s-A2s:75, AKo-AQo:75, AJo-A7o, A6o-A4o:75, A3o-A2o:50, KTs+, K9s-K6s:50, K5s-K2s:50, KTo+, K9o:50, QTs+, Q9s-Q6s:50, QTo+, Q9o:50, JTs, J9s-J7s:50, JTo, T9s:75, T8s-T7s:50, 98s:75, 97s:50, 87s:75, 76s:75, 65s:50, 54s:50, 43s:50'],
  ],
};

const BB_EARLY = '22+, A2s+, K2s+, Q2s+, J3s+, J2s:50, T4s+, 94s+, 84s+, 74s+, 64s+, 53s+, 43s, 32s:50, A5o+, A4o-A2o:50, K7o+, K6o:75, Q8o+, J8o+, T8o+, T7o:50, 98o, 97o:50, 87o, 86o:50, 76o, 75o:50, 65o:50, 54o:50';
const BB_MIDDLE = '22+, A2s+, K2s+, Q2s+, J2s+, T3s+, 93s+, 83s+, 73s+, 63s+, 53s+, 43s, 42s:50, 32s:50, A2o+, K3o+, K2o:50, Q6o+, Q5o:50, J7o+, J6o:50, T7o+, T6o:50, 97o+, 96o:50, 86o+, 85o:50, 76o, 75o:50, 65o, 64o:50, 54o, 53o:50';
const BB_BUTTON_50 = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s, A2o+, K2o+, Q5o+, J7o+, J6o:50, T7o+, T6o:50, 97o+, 96o:50, 87o, 86o:50, 76o, 75o:50, 65o:50, 54o:50';
const BB_BUTTON_100 = `${BB_BUTTON_50}, Q4o-Q3o:50, Q2o:25, J6o, J5o:50, J4o:25, T6o, T5o:50, T4o:25, 96o, 95o:50, 94o:25, 86o, 85o:50, 84o:25, 75o, 74o:50, 65o, 64o:50, 54o, 53o:50`;
const BB_SMALL_BLIND = '22+, A2s+, K2s+, Q2s+, J3s+, T4s+, 94s+, 84s+, 74s+, 64s+, 53s+, 43s, A2o+, K5o+, K4o-K3o:50, Q7o+, Q6o:50, J8o+, J7o:50, T8o+, T7o:50, 97o+, 96o:50, 87o, 86o:50, 76o, 75o:50, 65o, 54o:50';

export const SEVEN_MAX_35_BTN_BB_PLAY = `${BB_BUTTON_100}, Q4o-Q3o, Q2o:50, J4o:50, J3o:25, T4o:50, T3o:25, 94o:50, 93o:25, 84o:50, 83o:25, 73o:25, 63o:25, 52o:25, 43o:50`;
export const SEVEN_MAX_35_SB_OPEN_SHOVE = '88-44:35, 33-22:50, A8o-A2o:35, A5s-A2s:25, K8o-K6o:25, 76s:25, 65s:25';
export const SEVEN_MAX_35_RESHOVE: Readonly<Record<string, string>> = {
  'HJ-BB': 'TT-77:35, AQs:25, AQo:25, AJs-ATs:25, A5s-A2s:25',
  'CO-BB': 'TT-66:50, AQs-ATs:35, AQo-AJo:35, A9o-A7o:25, A5s-A2s:50, KQs:25, 98s:25',
  'BTN-SB': 'TT-66:50, AQs-A9s:50, AQo-ATo:50, A9o-A6o:35, A5s-A2s:50, KQo:35, KJs-KTs:35, QJs:25',
  'BTN-BB': '99-55:50, AJs-A8s:50, AJo-ATo:50, A9o-A5o:50, A5s-A2s:75, KQo:50, KJs-KTs:50, QJs:25, 98s:25',
  'SB-BB': 'TT-55:50, AJs-A7s:50, AJo-ATo:50, A9o-A5o:50, A5s-A2s:50, KQo:35, KJs-KTs:35, QJs:25, 87s:25',
};

type Matchup = [
  opener: Exclude<Position, 'BB'>, defender: Exclude<Position, 'UTG'>, sizes: readonly [number, number],
  threeBet: string, continueRange: string, deep?: { threeBet?: string; continueRange?: string },
];

// Each continue range includes calls and value 3-bets. The builder subtracts
// the aggressive frequencies to give the flatting range.
export const SEVEN_MAX_DEEP_DEFENSE: Matchup[] = [
  ['UTG', 'LJ', [6.5, 7.5], 'QQ+, AKs, AKo:75, JJ:25, AQs:25, A5s:25',
    '88+, AJs+, AQo+, KQs, KJs:25, QJs:25, JTs:25'],
  ['UTG', 'HJ', [6.5, 7.5], 'QQ+, AKs, AKo:75, JJ:25, AQs:25, A5s:50',
    '77+, ATs+, AQo+, AJo:50, KQs, KJs:50, QJs:50, JTs:25, T9s:25'],
  ['UTG', 'CO', [6.5, 8], 'QQ+, AKs, AKo:75, JJ:50, AQs:50, A5s:50, KQs:25',
    '66+, A9s+, AQo+, AJo:50, KJs+, KTs:50, QTs+, JTs, T9s:50, 98s:50'],
  ['UTG', 'BTN', [6.5, 8], 'JJ+, AKs, AKo, AQs:75, A5s:50, A4s:25, KQs:50, KJs:25',
    '55+, A9s+, A5s, K9s+, QTs+, J9s+, T9s, 98s, 87s:50, 76s:50, AJo+, KQo, QJo:50'],
  ['UTG', 'SB', [9, 11], 'JJ+, AKs, AKo, AQs:50, A5s:50, KQs:50',
    '77+, ATs+, A5s:50, AJo+, KTs+, QTs+, JTs, T9s:50, 98s:50, KQo'],
  ['UTG', 'BB', [9, 11], 'QQ+, JJ-TT:50, AKs, AKo, AQs-AJs:50, AQo:50, A5s-A2s:50, KQs:75, KJs:50, K9s:50', BB_EARLY],
  ['LJ', 'HJ', [6.5, 7.5], 'QQ+, AKs, AKo, JJ:50, AQs:50, A5s:50',
    '77+, ATs+, AQo+, AJo:50, KJs+, QJs:50, JTs:50, T9s:25'],
  ['LJ', 'CO', [6.5, 8], 'JJ+, AKs, AKo, AQs:50, A5s:50, KQs:50',
    '66+, ATs+, A9s:50, AJo+, KTs+, QTs+, JTs, T9s:50, 98s:50'],
  ['LJ', 'BTN', [6.5, 8], 'JJ+, AQs+, AKo, AJs:50, AQo:50, A5s:50, A4s:25, KQs:50',
    '44+, A8s+, A5s, A4s:50, AJo+, ATo:50, K9s+, KQo, QTs+, QJo:50, J9s+, T8s+, 98s, 87s, 76s:50'],
  ['LJ', 'SB', [9, 11], 'TT+, AQs+, AKo, AQo:75, AJs:50, A5s:75, KQs:75, KJs:50',
    '55+, A8s+, A5s, AJo+, ATo:50, K9s+, KQo, KJo:50, Q9s+, J9s+, T9s, T8s:50, 98s, 87s, 76s:50'],
  ['LJ', 'BB', [9, 11], 'JJ+, AQs+, AKo, AJs:50, A5s:75, A4s:50, KQs:50', `${BB_EARLY}, Q7o, J7o, 97o, 86o`],
  ['HJ', 'CO', [6.5, 8], 'TT+, AQs+, AKo, AQo:50, AJs:50, A5s:75, KQs:50',
    '66+, ATs+, A9s:50, A5s, AJo+, KTs+, KQo, QTs+, J9s+, T9s, 98s:50'],
  ['HJ', 'BTN', [7, 8], 'TT+, AQs+, AKo, AQo:75, AJs:75, ATs:50, A5s-A4s:75, KQs, KJs:50, QJs:50',
    '44+, A7s+, A5s-A4s, ATo+, K8s+, KJo+, Q9s+, QJo, J9s+, JTo:50, T8s+, 97s+, 87s, 76s, 65s:50'],
  ['HJ', 'SB', [9, 11], 'TT+, AJs+, AKo, AQo, A5s-A4s:75, KQs, KJs:50, QJs:50',
    '55+, A7s+, A5s-A4s, ATo+, K9s+, KJo+, Q9s+, QJo:50, J9s+, T8s+, 98s, 87s, 76s:50'],
  ['HJ', 'BB', [9, 11], 'JJ+, AJs+, AKo, AQo:75, A5s-A3s:75, KQs, KJs:50, QJs:50, T9s:25', BB_MIDDLE],
  ['CO', 'BTN', [7, 8], '88+, 77-66:50, ATs+, A9s-A6s:50, A5s-A3s:75, ATo+, A9o-A8o:75, KTs+, KJo+, KTo:50, QTs+, QJo, QTo:75, JTs, JTo:50, T9s:50, 98s:25',
    '33+, A2s+, A8o+, K6s+, K5s-K2s:50, K9o+, K8o:50, Q8s+, Q7s:50, QTo+, Q9o:50, J8s+, J7s:50, JTo, J9o:50, T7s+, T9o, T8o:50, 97s+, 98o:50, 86s+, 87o:50, 76s, 65s, 54s:50',
    { threeBet: 'TT+, AJs+, AJo+, A5s-A3s:75, ATs:50, ATo:25, KJs+, KTs:50, KQo, KJo:25, QJs:75, QTs:50, JTs:50, T9s:25',
      continueRange: '44+, 33-22:50, A7s+, A5s-A2s, ATo+, A8o-A7o:75, K8s+, K7s-K6s:75, KTo+, K9o:75, Q9s+, Q8s:75, QTo+, Q9o:75, J9s+, J8s:75, JTo, J9o:75, T8s+, T9o:50, 97s+, 98o:50, 87s, 76s, 65s:50' }],
  ['CO', 'SB', [9.5, 11.5], '99+, ATs+, AJo+, A5s-A3s:75, KTs+, KQo, KJo:50, QTs+, JTs, T9s:50',
    '44+, A6s+, A5s-A2s, ATo+, K8s+, KTo+, Q9s+, QTo+, J9s+, JTo, T8s+, 97s+, 87s, 76s, 65s:50'],
  ['CO', 'BB', [9.5, 11.5], 'TT+, ATs+, AJo+, A5s-A2s:75, KTs+, KQo, KJo:50, QTs+, JTs, T9s:50, 98s:25', BB_MIDDLE],
  ['BTN', 'SB', [10, 12.5], '77+, A8s+, A5s-A2s, A9o+, K9s+, KTo+, Q9s+, QJo, J9s+, T9s, 98s:50, 87s:50',
    '33+, A2s+, A5o+, K5s+, K9o+, Q7s+, Q9o+, J8s+, J9o+, T8s+, T9o, 97s+, 86s+, 76s, 65s, 54s:50',
    { threeBet: '88+, A9s+, A5s-A2s:75, ATo+, KTs+, KJo+, QTs+, QJo:50, JTs, J9s:50, T9s:75, 98s:50' }],
  ['BTN', 'BB', [9.25, 13], '88+, A7s+, A6s-A2s:75, A9o+, K8s+, KTo+, Q9s+, QTo+, J9s+, JTo:50, T8s+, 98s, 87s:50, 76s:50, 65s:50, 54s:50',
    BB_BUTTON_50, { threeBet: '99+, A9s+, A5s-A2s:75, ATo+, KTs+, KJo+, QTs+, QJo:50, JTs, J9s:50, T9s, 98s:50, 87s:50, 76s:25', continueRange: BB_BUTTON_100 }],
  ['SB', 'BB', [10, 11.5], '88+, A8s+, A5s-A2s:75, ATo+, KTs+, KJo+, QTs+, QJo:50, JTs, T9s, 98s:50, 87s:50, 76s:50',
    BB_SMALL_BLIND, { threeBet: '99+, A9s+, A5s-A2s:75, ATo+, KTs+, KJo+, QTs+, QJo:50, JTs, T9s:75, 98s:75, 87s:50, 76s:50, 65s:25' }],
];
