// Explicit training sizes. A range's unused frequency goes to the passive
// option. The first-in and BB defense flats are what remains of participation.
const BUTTON_PLAY = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s, A2o+, K2o+, Q2o+, J2o+, T3o+, T2o:50, 94o+, 93o:75, 92o:50, 84o+, 83o:75, 82o:25, 74o+, 73o:75, 72o:25, 64o+, 63o:50, 62o:25, 54o, 53o:75, 52o:25, 43o:75, 42o:25';
const BIG_BLIND_DEFEND = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 93s+, 83s+, 73s+, 63s+, 53s+, 43s, A2o+, K2o+, Q3o+, Q2o:50, J5o+, J4o:50, T6o+, T5o:50, 96o+, 95o:50, 86o+, 85o:50, 75o+, 74o:50, 65o, 64o:50, 54o:50';
const ISO_DEFEND = '22+, A2s+, A2o+, K2s+, K5o+, K4o-K2o:50, Q5s+, Q4s-Q2s:50, Q8o+, Q7o-Q6o:50, J6s+, J5s-J4s:50, J8o+, J7o:50, T6s+, T5s:50, T8o+, T7o:50, 96s+, 98o, 97o:50, 85s+, 87o, 86o:50, 74s+, 76o:50, 64s+, 54s, 53s:50, 43s:50';
const THREE_BET_DEFEND = '66+, 55-22:50, A2s+, A9o+, A8o-A5o:50, K6s+, K5s-K2s:50, KTo+, K9o:50, Q8s+, Q7s-Q5s:50, QTo+, Q9o:50, J8s+, J7s:50, JTo, J9o:50, T8s+, T7s:50, T9o:50, 97s+, 96s:50, 86s+, 76s, 75s:50, 65s, 54s:50';

type BetLine = { size: number; raise: string; jam: string };

interface DepthRanges {
  depth: 15 | 20 | 25;
  open: BetLine;
  iso: BetLine;
  threeBet: BetLine;
  limpReraise: string;
  fourBet: string;
}

export const HEADS_UP_TOURNAMENT_RANGES: DepthRanges[] = [
  {
    depth: 15,
    open: {
      size: 2,
      raise: 'QQ+:75, JJ-TT:50, 99-88:25, AQs+:75, AJs-ATs:50, A9s-A2s:25, KTs+:50, K9s:25, QTs+:50, Q9s:25, JTs:50, J9s:25, T9s:50, T8s:25, 98s:25, 87s:25, 76s:25, AJo+:75, ATo:50, A9o-A8o:25, KJo+:50, KTo:25, QJo:50, QTo:25, JTo:25, T9o:25',
      jam: '77-22:75, 88:50, 99:25, A9o-A2o:50, ATo:25, K8o-K5o:25, K9s:25, Q8s:25, J8s:25, T8s:25, 98s:25, 87s:25, 76s:25, 65s:25',
    },
    iso: {
      size: 3,
      raise: 'TT+, 99-88:50, ATs+, A9s-A6s:50, KTs+, K9s-K7s:50, QTs+, Q9s-Q8s:50, JTs, J9s-J8s:50, T9s, T8s:50, AJo+:75, ATo:50, KJo+, KTo:50, QJo:75, QTo:50, JTo:50, T9o:50, 98o:25, 74o:25, 62s:25, 53s:25',
      jam: '77-22, 88:50, ATo-A8o:50, A7o-A2o:75, A5s-A2s:50, K8o-K6o:25, 98s:50, 87s:50, 76s:50, 65s:50, 54s:50',
    },
    threeBet: {
      size: 5,
      raise: 'JJ+, AKs, AQs:75, AKo, AQo:50, AJs:50, A5s-A4s:50, KQs:75, KJs:50, K9s-K8s:25, Q9s:25, KTo:25, QTo:25',
      jam: '88-55, TT-99:75, 44-22:50, AQs:25, AQo:50, AJo, ATo-A8o:75, A7o-A2o:25, ATs-A8s:50, KQs:25, KQo:50, KJs:25, QJs:25, JTs:25, T9s:25, 98s:25',
    },
    limpReraise: 'QQ+, JJ-TT:75, 99:50, 88:25, AQs+, AJs:75, ATs:50, A5s-A4s:25, AJo+, ATo:50, A9o-A8o:25, KQs:75, KJs:25',
    fourBet: 'QQ+, JJ-TT:75, 99-88:50, AQs+, AJs:50, ATs:25, AKo, AQo:75, AJo:25, A5s-A4s:25, KQs:25',
  },
  {
    depth: 20,
    open: {
      size: 2,
      raise: 'QQ+:75, JJ-88:75, 77-66:50, 55-44:25, ATs+:75, A9s-A6s:50, A5s-A2s:50, KTs+:75, K9s-K5s:50, K4s-K2s:25, QTs+:75, Q9s-Q6s:50, Q5s-Q2s:25, JTs:75, J9s-J7s:50, J6s-J4s:25, T9s-T8s:75, T7s-T5s:25, 98s-97s:50, 87s-86s:50, 76s-75s:50, 65s:50, 54s:25, ATo+:75, A9o-A6o:50, A5o-A2o:25, KTo+:75, K9o-K8o:50, K7o-K5o:25, QTo+:75, Q9o-Q8o:50, Q7o-Q6o:25, JTo:75, J9o:50, J8o:25, T9o:50, T8o:25, 98o:25, 87o:25',
      jam: '66-22:25, A7o-A2o:25, 76s:25, 65s:25, 54s:25',
    },
    iso: {
      size: 3.5,
      raise: 'TT+, 99-88:75, 77:50, ATs+, A9s-A6s:75, A5s-A2s:50, KTs+, K9s-K7s:75, K6s-K4s:50, QTs+, Q9s-Q8s:75, Q7s-Q6s:50, JTs, J9s-J7s:75, T9s, T8s-T7s:75, 98s:50, 97s:50, 87s:50, AJo+, ATo-A8o:75, KJo+, KTo-K9o:75, QJo, QTo-Q9o:75, JTo-J9o:75, T9o:75, 98o:50, 86o:25, 74o:25, 62s:50, 53s:50',
      jam: '77-22:50, 88:25, A7o-A2o:50, A9o-A8o:25, 98s:25, 87s:25, 76s:50, 65s:25, 54s:25',
    },
    threeBet: {
      size: 5.5,
      raise: 'TT+, AQs+, AKo, AQo:75, AJs-ATs:50, A5s-A4s:75, A3s-A2s:50, KJs+, KTs:75, K9s-K8s:50, QJs:75, QTs:50, Q9s:50, JTs:50, KQo:75, KJo:50, KTo:25, QJo:25, QTo:25',
      jam: '99-77:75, 66-44:50, 33-22:25, AQo:25, AJo-ATo:75, A9o-A6o:50, A5o-A2o:25, AJs-ATs:50, KQo:25, QJs:25, JTs:25, 98s:25',
    },
    limpReraise: 'QQ+, JJ-TT:50, 99:25, AQs+, AJs:50, ATs:25, A5s:25, AKo, AQo:75, AJo:50, KQs:50',
    fourBet: 'QQ+, JJ-TT:50, 99:25, AQs+, AJs:50, A5s-A4s:25, AKo, AQo:75, AJo:25, KQs:25',
  },
  {
    depth: 25,
    open: {
      size: 2,
      raise: 'KK+, QQ-JJ:75, TT-88:75, 77-44:50, 33-22:25, ATs+, A9s-A6s:75, A5s-A2s:75, KTs+, K9s-K5s:75, K4s-K2s:50, QTs+, Q9s-Q6s:75, Q5s-Q2s:50, JTs, J9s-J7s:75, J6s-J4s:50, T9s-T7s:75, T6s-T4s:50, 98s-97s:75, 96s-94s:50, 87s-86s:75, 85s-84s:50, 76s-75s:75, 74s:50, 65s:75, 64s:50, 54s:50, ATo+, A9o-A6o:75, A5o-A2o:50, KTo+, K9o-K8o:75, K7o-K5o:50, K4o-K2o:25, QTo+, Q9o-Q8o:75, Q7o-Q6o:50, Q5o-Q4o:25, JTo, J9o-J8o:75, J7o-J6o:50, T9o-T8o:75, T7o:50, 98o:75, 97o:50, 87o:50, 76o:25, 65o:25',
      jam: '55-22:10, A5o-A2o:10',
    },
    iso: {
      size: 4,
      raise: '88+, 77-66:75, 55-44:50, A8s+, A7s-A2s:75, KTs+, K9s-K5s:75, K4s-K2s:50, QTs+, Q9s-Q7s:75, Q6s-Q4s:50, J9s+, J8s-J6s:75, T9s, T8s-T6s:75, 98s-97s:75, 96s:50, 87s-86s:75, 76s:75, 75s:50, 65s:50, ATo+, A9o-A6o:75, A5o-A3o:50, KTo+, K9o-K7o:75, QTo+, Q9o-Q8o:75, J9o+, J8o:75, T9o, T8o:75, 98o:75, 87o:50, 76o:50, 64o:25, 74o:25, 62s:50',
      jam: '55-22:25, A6o-A2o:25, 76s:25, 65s:25',
    },
    threeBet: {
      size: 6,
      raise: '99+, AJs+, ATs:75, A9s-A6s:50, A5s-A2s:75, AQo+, AJo:75, ATo:50, KTs+, K9s-K6s:50, QTs+, Q9s-Q7s:50, JTs, J9s-J8s:50, T9s-T8s:50, 98s:50, KQo, KJo:75, KTo:50, QJo:50, QTo:25, JTo:25',
      jam: '88-66:50, 55-22:25, AJo:25, ATo-A8o:50, A7o-A5o:25, ATs:25, KJo:25',
    },
    limpReraise: 'QQ+, JJ-TT:50, AQs+, AJs:50, A5s:25, AKo, AQo:50, AJo:25, KQs:25',
    fourBet: 'QQ+, JJ-TT:50, AQs+, AJs:25, A5s-A4s:25, AKo, AQo:50, KQs:25',
  },
];

export const HEADS_UP_CONTINUE = { open: BUTTON_PLAY, 'vs-open': BIG_BLIND_DEFEND, 'vs-iso': ISO_DEFEND, 'vs-3bet': THREE_BET_DEFEND };
