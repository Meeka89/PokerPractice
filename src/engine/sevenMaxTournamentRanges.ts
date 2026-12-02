export const SEVEN_MAX_DEPTHS = [5, 10, 15, 20, 25] as const;
export type SevenMaxDepth = typeof SEVEN_MAX_DEPTHS[number];
type Opening = [position: string, smallRaise: string, shove: string];

export const SEVEN_MAX_SB_PLAY = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s:50, A2o+, K2o+, Q2o+, J4o+, J3o:50, T5o+, T4o:50, 95o+, 94o:50, 85o+, 84o:50, 75o+, 74o:50, 64o+, 63o:50, 54o, 53o:50, 43o:50';

// An original study mix guided by published seven-handed opening frequencies
// and the 5 BB big-blind-ante push/fold references. Order is preflop order.
export const SEVEN_MAX_OPENS: Record<SevenMaxDepth, Opening[]> = {
  5: [
    ['UTG', '', '22+, A2s+, A4o+, K6s+, KTo+, K9o:50, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s:50'],
    ['LJ', '', '22+, A2s+, A2o+, K4s+, K9o+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s, 97s:50, Q9o:50'],
    ['HJ', '', '22+, A2s+, A2o+, K2s+, K8o+, Q6s+, Q9o+, J7s+, J9o+, T7s+, 97s+, 87s, 76s:50'],
    ['CO', '', '22+, A2s+, A2o+, K2s+, K6o+, Q4s+, Q8o+, J6s+, J9o+, T7s+, T9o, 97s+, 86s+, 76s, 65s:50'],
    ['BTN', '', '22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q6o+, Q5o:50, J4s+, J7o+, T6s+, T8o+, 96s+, 98o, 86s+, 76s, 65s:50'],
    ['SB', '', '22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q2o+, J2s+, J2o+, T2s+, T3o+, T2o:50, 92s+, 94o+, 93o:50, 82s+, 85o+, 84o:50, 73s+, 75o+, 63s+, 65o, 53s+, 43s'],
  ],
  10: [
    ['UTG', 'QQ+, JJ-TT:50, AKs, AQs:50, AKo:50, AJs:50, ATs-A9s:25, AQo:50, KQs:50, KQo:25, QJs:25, JTs:25, T9s:25', 'JJ-TT:50, 99-22, AQs:50, AKo:50, AJs:50, ATs-A9s:75, A8s-A2s, AQo:50, AJo-A8o, KQs:50, KJs-KTs, KQo:75, QJs:75, QTs, QJo:50, JTs:75, J9s:50, T9s:50, T8s:50, 98s:50'],
    ['LJ', 'QQ+, AKs, AQs:50, AKo:50, AJs:50, KQs:50, KJs:25, QJs:50, JTs:50', 'JJ-22, AQs:50, AKo:50, AJs:50, ATs-A2s, AQo-A9o, KQs:50, KJs:75, KTs-K9s, KQo, QJs:50, QTs, JTs:50, T9s, 98s:50'],
    ['HJ', 'QQ+, AKs, AQs:75, AKo:50, AJs:50, KQs:75, KJs:50, QJs:50, JTs:50, T9s:25', 'JJ-22, AQs:25, AKo:50, AJs:50, ATs-A2s, AQo-A8o, KQs:25, KJs:50, KTs-K8s, KJo+, QJs:50, QTs-Q9s, QJo, JTs:50, J9s, T9s:75, 98s, 87s:50'],
    ['CO', 'QQ+, AKs, AQs:75, AKo:50, AJs:50, KQs:75, KJs:50, QJs:50, JTs:50, T9s:25', 'JJ-22, AQs:25, AKo:50, AJs:50, ATs-A2s, AQo-A5o, A4o:50, KQs:25, KJs:50, KTs-K5s, KTo+, QJs:50, QTs-Q8s, QTo+, JTs:50, J9s-J8s, JTo, T9s:75, T8s, 98s, 87s, 76s:50'],
    ['BTN', 'QQ+:75, JJ-TT:25, AKs-AQs:75, AJs-ATs:50, AKo:75, AQo-AJo:50, KTs+:50, QTs+:50, JTs:50, T9s:50, 98s:25', '99-22, TT-JJ:75, QQ+:25, AKs-AQs:25, AJs-ATs:50, A9s-A2s, AKo:25, AQo-AJo:50, ATo-A2o, KTs+:50, K9s-K2s, K8o+, QTs+:50, Q9s-Q5s, Q9o+, JTs:50, J9s-J7s, J9o+, T9s:50, T8s-T7s, T9o, 98s:75, 97s, 87s, 76s, 65s:50'],
    ['SB', 'QQ+:75, JJ-TT:25, AKs-AQs:50, AJs-ATs:25, AKo:50, AQo-AJo:25, KQs:25, J9s-J8s:25', '99-22, JJ-TT:50, QQ:25, AKs-AQs:50, AJs-ATs:75, A9s-A2s, AKo:50, AQo-AJo:75, ATo-A2o, KQs:75, KJs-K2s, K2o+, Q2s+, Q4o+, Q3o-Q2o:50, J5s+, J7o+, J9s-J8s:75, T5s+, T8o+, T7o:50, 96s+, 98o-97o, 86s+, 87o, 75s+, 76o, 65s, 54s, 43s'],
  ],
  15: [
    ['UTG', '55+, 44:50, A6s+, A5s-A4s:75, A3s-A2s:50, ATo+, K9s+, KJo+, QTs+, QJo:50, JTs, T9s:50', '44:50, 33-22:25, A5s-A4s:25'],
    ['LJ', '55+, 44-22:50, A6s+, A5s-A2s:75, A9o+, K8s+, KTo:50, KJo+, Q9s+, QJo, J9s+, T9s, 98s:50', '44-22:50, A5s-A2s:25'],
    ['HJ', '55+, 44-22:50, A6s+, A5s-A2s:50, A9o+, A8o:50, K7s+, KTo+, Q8s+, QTo+, J8s+, JTo:50, T8s+, 98s, 87s:50', '44-22:50, A5s-A2s:50, A8o:25'],
    ['CO', '66+, 55-44:50, A6s+, A5s-A2s:50, A8o+, A7o-A5o:50, K5s+, K9o+, Q7s+, Q9o+, J8s+, J9o+, T8s+, T9o:50, 97s+, 87s, 76s:50', '55-44:50, 33-22, A5s-A2s:50, A7o-A5o:50'],
    ['BTN', '77+, 66-55:50, A6s+, A5s-A2s:50, A9o+, A8o-A6o:50, K2s+, K8o+, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s:50', '66-55:50, 44-22, A5s-A2s:50, A8o-A6o:50, A5o-A2o'],
    ['SB', 'QQ+:75, JJ-TT:50, AJs+:50, ATs:25, AQo+:50, AJo-ATo:25, KTs+:50, KQo:50, QTs+:25, JTs:25', '99-22, TT:50, AQs-AJs:50, ATs-A2s:75, AQo:50, AJo-ATo:75, A9o-A2o, KTs:50, K9s-K2s:75, KQo:50, KJo-K5o:75, QTs-Q5s:50, QJo-Q7o:50, JTs-J7s:50, JTo-J8o:50, T7s+:50, T9o:50, 97s+:50, 87s:50, 76s:50, 65s:50'],
  ],
  20: [
    ['UTG', '55+, 44:50, A6s+, A5s-A4s:75, A3s-A2s:50, A9o+, A8o:25, K8s+, KJo+, Q9s+, QJo, J9s+, T9s:75, 98s:50', ''],
    ['LJ', '55+, 44:50, A6s+, A5s, A4s-A2s:50, A9o+, A8o:50, K7s+, KTo+, Q8s+, QJo, QTo:50, J9s+, T9s, 98s:50', ''],
    ['HJ', '44+, 33-22:50, A2s+, A8o+, A7o:50, K6s+, KTo+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s:50', ''],
    ['CO', '55+, 44-22:50, A2s+, A7o+, K5s+, K9o+, Q7s+, Q9o+, J7s+, J9o+, T7s+, T9o:50, 97s+, 87s, 76s:50', '44-22:25, A6o-A5o:25'],
    ['BTN', '55+, 44:50, A6s+, A5s-A2s:50, AJo+, ATo-A7o:50, A6o-A2o:50, K2s+, K8o+, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 86s+, 76s:75, 65s:50', '44:50, 33-22, A5s-A2s:50, ATo-A7o:50, A6o-A2o:25'],
    ['SB', 'QQ+:75, JJ-TT:50, AJs+:50, ATs:25, AQo+:50, AJo:25, KTs+:50, KQo:50, QJs:50, QTs:25, JTs:25', '99-22:75, ATs-A2s:50, AQo:25, AJo:50, ATo-A2o:75, K9s-K4s:50, KJo-K6o:50, Q9s-Q5s:50, QJo-Q8o:50, J9s-J8s:50, JTo-J9o:50, T9s:50, T9o:50, 98s:50, 87s:50, 76s:50, 65s:50'],
  ],
  25: [
    ['UTG', '55+, 44:25, A6s+, A5s, A4s-A2s:50, ATo+, K8s+, K7s-K6s:50, KJo+, Q9s+, Q8s:50, QJo, QTo:50, J9s+, J8s:50, T9s, T8s:50, 98s', ''],
    ['LJ', '55+, 44:50, A3s+, A2s:50, A9o+, A8o:50, K6s+, KTo+, Q8s+, QTo+, J8s+, T9s, T8s:50, 98s, 87s:50', ''],
    ['HJ', '44+, 33-22:50, A2s+, A7o+, K5s+, K9o+, Q7s+, QTo+, J8s+, JTo, T8s+, 98s, 87s, 76s:50', ''],
    ['CO', '33+, 22:50, A2s+, A5o+, K3s+, K8o+, Q6s+, Q9o+, J7s+, J9o+, T7s+, T9o, 97s+, 86s+, 76s, 65s:50', ''],
    ['BTN', '55+, 44-33:50, A6s+, A5s-A2s:75, ATo+, A9o-A6o:75, A5o-A2o:50, K2s+, K8o+, K7o:75, K6o:50, Q5s+, Q4s:50, Q3s-Q2s:25, Q9o+, Q8o:75, JTs:50, J9s-J7s, J9o+, J8o:50, T7s+, T9o, T8o:50, 96s+, 98o-97o:50, 86s+, 87o:50, 76s:50, 65s:50', '44-33:50, 22, A5s-A2s:25, A9o-A8o:25, JTs:50'],
    ['SB', 'QQ+:75, JJ-TT:50, AJs+:50, ATs:25, AQo+:50, AJo:25, KTs+:50, KQo:50, QTs+:50, JTs:50, Q9o-Q6o:25', 'TT-99:25, 88-22:75, ATs-A2s:50, AJo-ATo:50, A9o-A2o:65, K9s-K4s:50, KQo:50, KJo-K8o:50, QJs:25, Q9s-Q6s:25, QJo-QTo:50, JTo:50, J9s:25, T9s:50, 98s:25, 87s:25, 76s:25, 65s:25, 65o:25'],
  ],
};
