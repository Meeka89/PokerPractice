import { makeStudyChart } from './lowStakesCharts.ts';
import type { Chart, ChartSpot } from './charts.ts';
import { UNITS_PER_BB } from './types.ts';

type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';
type Opening = [position: Position, raises: string, shoves: string, limps?: string];
type ShallowDepth = 5 | 10 | 15;
type CallOff = [opener: Position, hero: Position, five: string, ten: string, fifteen: string];
// Against a small open: hands to shove, flat, and call when the opener faces that shove.
type Defense = [opener: Position, hero: Position, shove: string, flat: string, callOff: string];

const OPENINGS: Record<ShallowDepth | 20, Opening[]> = {
  5: [
    ['UTG', '', '22+, A2s+, A7o+, K8s+, KTo+, Q9s+, QTo+, J9s+, JTo, T9s'],
    ['HJ', '', '22+, A2s+, A4o+, K6s+, K9o+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s'],
    ['CO', '', '22+, A2s+, A2o+, K4s+, K8o+, Q6s+, Q9o+, J7s+, J9o+, T7s+, T9o, 97s+, 87s, 76s'],
    ['BTN', '', '22+, A2s+, A2o+, K2s+, K5o+, Q4s+, Q8o+, J6s+, J8o+, T6s+, T8o+, 96s+, 98o, 85s+, 87o, 75s+, 64s+, 54s'],
    ['SB', '', '22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q4o+, J2s+, J6o+, T3s+, T7o+, 94s+, 97o+, 84s+, 86o+, 74s+, 76o, 63s+, 65o, 53s+, 54o, 43s'],
  ],
  10: [
    ['UTG', 'AA-KK:50, AKs:50', 'QQ-22, AA-KK:50, AKs:50, AQs-A8s, A5s-A4s, ATo+, KTs+, QTs+, JTs, T9s:50'],
    ['HJ', 'AA-KK:50, AKs:50, KQs:25', 'QQ-22, AA-KK:50, AKs:50, AQs-A7s, A5s-A2s, A9o+, KQs:75, KJs-K9s, KJo+, QTs+, JTs, T9s, 98s:50'],
    ['CO', 'AA-KK:50, AKs:50, AQs:25, KQs:25', 'QQ-22, AA-KK:50, AKs:50, AQs:75, AJs-A2s, A7o+, KQs:75, KJs-K8s, KTo+, Q9s+, QJo, J9s+, T9s, 98s, 87s:50'],
    ['BTN', 'AA-KK:50, AKs:50, AQs:25, KQs:25, KJs:25, QJs:25', 'QQ-22, AA-KK:50, AKs:50, AQs:75, AJs-A2s, A2o+, KQs:75, KJs:75, KTs-K7s, KTo+, QJs:75, QTs-Q8s, QTo+, J8s+, JTo, T8s+, 98s, 87s'],
    ['SB', 'AA-KK:50, AKs:50, AQs:25, KQs:25', 'QQ-22, AA-KK:50, AKs:50, AQs:75, AJs-A2s, A2o+, KQs:75, KJs-K2s, K5o+, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 86s+, 76s, 65s, 54s'],
  ],
  15: [
    ['UTG', '66+, A7s+, A5s-A4s:75, ATo+, KTs+, QTs+, JTs, T9s:50', '55-22:50, A5s-A4s:25'],
    ['HJ', '66+, A6s+, A5s-A2s:50, A9o+, K9s+, KJo+, QTs+, J9s+, T9s, 98s:50', '55-22, A5s-A2s:50, A8o:50'],
    ['CO', '77+, A7s+, A6s-A2s:50, A8o+, K7s+, KTo+, Q8s+, QTo+, J8s+, JTo, T9s:75, T8s, 98s, 87s:50', '66-22, A6s-A2s:50, A7o-A5o:50, T9s:25'],
    ['BTN', '77+, A6s+, A8o+, K4s+, K9o+, Q7s+, Q9o+, J9s-J8s, JTs:50, J9o+, T8s, T9s:50, T9o, 97s+, 87s, 76s', '66-22, A7o-A2o, A5s-A2s, JTs:50, T9s:50'],
    ['SB', '88+, A9s+, A9o+, KTs+, KTo+, QTs+, QJo, JTs', '77-22, A8o-A2o, A4s-A2s, K9o-K7o, K7s-K5s:50', 'A8s-A5s, K9s-K8s, K7s-K5s:50, K4s-K2s, K6o-K5o, Q9s-Q4s, QTo-Q8o, J9s-J6s, JTo-J8o, T9s-T6s, T9o, 96s+, 85s+, 75s+, 64s+, 54s, 43s'],
  ],
  20: [
    ['UTG', '55+, 44-22:50, A6s+, A5s-A2s:50, ATo+, KTs+, KQo, QTs+, JTs, T9s:50', ''],
    ['HJ', '44+, 33-22:50, A2s+, A9o+, K9s+, KJo+, Q9s+, QJo, J9s+, T9s, 98s:50', ''],
    ['CO', '55+, 44-22:50, A2s+, A8o+, K7s+, K9o+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s, 87s', '44-22:50, A7o-A5o:50'],
    ['BTN', '77+, 66-22:25, A6s+, A5s-A2s:50, A9o+, K5s+, K4s-K2s:50, K8o+, Q7s+, Q9o+, Q8o:50, JTs:50, J9s-J7s, J9o+, J8o:50, T9s:50, T8s-T7s, T9o, T8o:50, 97s+, 98o:50, 86s+, 76s, 65s, 64s:50', '66-22:75, A5s-A2s:50, A8o-A2o, JTs:50, T9s:50'],
    ['SB', 'TT+, ATs+, AQo+, KJs+, KQo, QJs:50', '99-22, A9s-A2s, AJo-A2o, KJo-K9o:50, K9s-K6s:50', 'KTs, K9s-K6s:50, K5s-K2s, KJo-K9o:50, K8o-K6o, QJs:50, QTs-Q3s, QJo-Q8o, J5s+, J9o+, T6s+, T9o, 95s+, 85s+, 75s+, 64s+, 54s, 43s'],
  ],
};

const CALL_OPEN_SHOVE: CallOff[] = [
  ['UTG', 'HJ', '77+, ATs+, AJo+, KQs', 'TT+, AQs+, AKo', 'JJ+, AQs+, AKo'],
  ['UTG', 'CO', '66+, A9s+, ATo+, KQs', '99+, AJs+, AQo+', 'TT+, AQs+, AKo'],
  ['UTG', 'BTN', '55+, A8s+, ATo+, KJs+, KQo', '88+, AJs+, AQo+', 'TT+, AJs+, AQo+'],
  ['UTG', 'SB', '55+, A8s+, ATo+, KJs+, KQo', '88+, AJs+, AQo+', 'TT+, AJs+, AQo+'],
  ['UTG', 'BB', '22+, A2s+, A5o+, K8s+, KTo+, QTs+, QJo, JTs', '55+, A8s+, ATo+, KJs+, KQo', '77+, ATs+, AJo+, KQs'],
  ['HJ', 'CO', '66+, A8s+, ATo+, KJs+', '88+, AJs+, AQo+', 'TT+, AQs+, AQo+'],
  ['HJ', 'BTN', '55+, A7s+, A9o+, KTs+, KQo, QJs', '77+, ATs+, AJo+, KQs', '99+, AJs+, AQo+'],
  ['HJ', 'SB', '44+, A6s+, A9o+, KTs+, KQo, QJs', '77+, ATs+, AJo+, KQs', '99+, AJs+, AQo+'],
  ['HJ', 'BB', '22+, A2s+, A3o+, K7s+, K9o+, Q9s+, QTo+, J9s+, T9s', '44+, A7s+, A9o+, KTs+, KQo', '66+, A9s+, ATo+, KQs'],
  ['CO', 'BTN', '44+, A5s+, A8o+, KTs+, KQo, QJs', '66+, A9s+, ATo+, KQs', '88+, ATs+, AJo+, KQs'],
  ['CO', 'SB', '33+, A4s+, A8o+, K9s+, KJo+, QTs+, JTs:50', '66+, A8s+, ATo+, KJs+, KQo:50', '77+, ATs+, AJo+, KQs'],
  ['CO', 'BB', '22+, A2s+, A2o+, K5s+, K8o+, Q8s+, Q9o+, J8s+, JTo, T9s, 98s:50', '33+, A5s+, A8o+, K9s+, KJo+, QTs+', '66+, A8s+, ATo+, KJs+, KQo'],
  ['BTN', 'SB', '22+, A2s+, A6o+, K8s+, KTo+, QTs+, QJo, JTs', '66+, A9s+, ATo+, KQs', '66+, A9s+, ATo+, KQs'],
  ['BTN', 'BB', '22+, A2s+, A2o+, K3s+, K6o+, Q6s+, Q8o+, J7s+, J9o+, T7s+, T9o, 97s+, 87s', '44+, A7s+, A9o+, KTs+, KQo, QJs', '55+, A8s+, ATo+, KJs+, KQo'],
  ['SB', 'BB', '22+, A2s+, A2o+, K2s+, K3o+, Q3s+, Q6o+, J5s+, J8o+, T6s+, T8o+, 96s+, 98o, 86s+, 87o, 76s, 65s', '22+, A2s+, A5o+, K8s+, KTo+, QTs+, QJo, JTs', '44+, A6s+, A9o+, KTs+, KQo, QJs'],
];

const DEFENSE: Record<ShallowDepth, Defense[]> = {
  5: [
    ['UTG', 'HJ', '77+, ATs+, AQo+, KQs', '', '55+, A8s+, ATo+, KJs+, KQo'],
    ['UTG', 'CO', '66+, A9s+, AJo+, KQs', '', '44+, A7s+, ATo+, KJs+, KQo'],
    ['UTG', 'BTN', '55+, A8s+, ATo+, KJs+, KQo', '', '33+, A5s+, A9o+, KTs+, KQo, QJs'],
    ['UTG', 'SB', '55+, A8s+, ATo+, KJs+, KQo', '', '33+, A5s+, A9o+, KTs+, KQo, QJs'],
    ['UTG', 'BB', '44+, A7s+, ATo+, KTs+, KQo', '33-22, A6s-A2s, A9o-A4o, K9s-K3s, KJo-K9o, Q7s+, QTo+, J8s+, JTo, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s', '22+, A2s+, A7o+, K9s+, KTo+, QTs+, JTs'],
    ['HJ', 'CO', '66+, A8s+, ATo+, KJs+', '', '44+, A6s+, A9o+, KTs+, KQo, QJs'],
    ['HJ', 'BTN', '44+, A7s+, A9o+, KTs+, KQo, QJs', '', '22+, A4s+, A8o+, K9s+, KJo+, QTs+, JTs'],
    ['HJ', 'SB', '44+, A7s+, A9o+, KTs+, KQo, QJs', '', '22+, A4s+, A8o+, K9s+, KJo+, QTs+, JTs'],
    ['HJ', 'BB', '33+, A5s+, A8o+, K9s+, KJo+, QJs', '22, A4s-A2s, A7o-A2o, K8s-K2s, KTo-K8o, QTs-Q5s, Q9o+, J7s+, J9o+, T7s+, T9o, 95s+, 85s+, 74s+, 64s+, 54s, 43s', '22+, A2s+, A5o+, K8s+, KTo+, Q9s+, QJo, JTs'],
    ['CO', 'BTN', '44+, A6s+, A8o+, KTs+, KQo, QJs', '', '22+, A3s+, A7o+, K8s+, KTo+, QTs+, JTs'],
    ['CO', 'SB', '33+, A5s+, A8o+, K9s+, KJo+, QTs+, JTs', '', '22+, A2s+, A6o+, K8s+, KTo+, Q9s+, QJo, JTs'],
    ['CO', 'BB', '22+, A4s+, A7o+, K8s+, KTo+, QTs+, JTs', 'A3s-A2s, A6o-A2o, K7s-K2s, K9o-K5o, Q9s-Q4s, Q8o+, J9s-J5s, J8o+, T6s+, T8o+, 95s+, 98o, 85s+, 87o, 74s+, 64s+, 54s, 43s', '22+, A2s+, A4o+, K7s+, K9o+, Q8s+, QTo+, J9s+, T9s'],
    ['BTN', 'SB', '22+, A2s+, A6o+, K8s+, KTo+, QTs+, QJo, JTs', '', '22+, A2s+, A3o+, K6s+, K9o+, Q8s+, QTo+, J9s+, T9s'],
    ['BTN', 'BB', '22+, A2s+, A5o+, K7s+, KTo+, Q9s+, QJo, JTs', 'A4o-A2o, K6s-K2s, K9o-K3o, Q8s-Q2s, QTo-Q6o, J9s-J3s, J7o+, T4s+, T7o+, 94s+, 97o+, 84s+, 86o+, 73s+, 75o+, 63s+, 65o, 53s+, 43s', '22+, A2s+, A2o+, K5s+, K8o+, Q7s+, Q9o+, J8s+, JTo, T8s+, 98s'],
    ['SB', 'BB', '22+, A2s+, A3o+, K5s+, K8o+, Q8s+, QTo+, J9s+, T9s', 'A2o, K4s-K2s, K7o-K2o, Q7s-Q2s, Q9o-Q4o, J8s-J2s, J6o+, T8s-T3s, T7o+, 93s+, 96o+, 83s+, 85o+, 73s+, 74o+, 63s+, 64o+, 53s+, 54o, 43s', '22+, A2s+, A2o+, K2s+, K5o+, Q5s+, Q8o+, J7s+, J9o+, T7s+, T9o, 97s+, 87s, 76s'],
  ],
  10: [
    ['UTG', 'HJ', '88+, AJs+, AQo+', '', '99+, AQs+, AKo'],
    ['UTG', 'CO', '77+, ATs+, AQo+, KQs', '', '88+, AJs+, AQo+'],
    ['UTG', 'BTN', '77+, ATs+, AJo+, KQs', '66-55:50, KJs:50, QJs:50', '77+, AJs+, AQo+'],
    ['UTG', 'SB', '77+, ATs+, AJo+, KQs', '', '77+, AJs+, AQo+'],
    ['UTG', 'BB', '66+, A9s+, AJo+, KQs, A5s:50', '55-22, A8s-A6s, A5s:50, A4s-A2s, ATo-A6o, KJs-K7s, KQo-KTo, Q8s+, QTo+, J8s+, JTo, T8s+, 97s+, 87s, 76s, 65s, 54s', '66+, ATs+, AJo+, KQs'],
    ['HJ', 'CO', '77+, ATs+, AQo+, KQs', '66-55:50, KJs:50', '88+, AJs+, AQo+'],
    ['HJ', 'BTN', '66+, A9s+, AJo+, KJs+, A5s:50', '55-44:50, A8s-A7s:50, QJs, JTs, T9s:50', '77+, ATs+, AJo+, KQs'],
    ['HJ', 'SB', '66+, A9s+, AJo+, KJs+, A5s:50', '55:50, QJs:50', '77+, ATs+, AJo+, KQs'],
    ['HJ', 'BB', '55+, A8s+, ATo+, KJs+, A5s:50', '44-22, A7s-A6s, A5s:50, A4s-A2s, A9o-A4o, KTs-K5s, KQo-K9o, Q7s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s', '55+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'BTN', '55+, A8s+, ATo+, KJs+, A5s:50', '44-33:50, A7s-A6s:50, KTs:50, QJs, JTs, T9s:50', '66+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'SB', '55+, A8s+, ATo+, KTs+, KQo, A5s:50', '44:50, QJs:50, JTs:50', '55+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'BB', '44+, A8s+, ATo+, KJs+, KQo, A5s:50', '33-22, A7s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K3s, KJo-K8o, Q6s+, Q9o+, J6s+, J9o+, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s', '44+, A8s+, A9o+, KTs+, KQo, QJs'],
    ['BTN', 'SB', '44+, A7s+, A9o+, KTs+, KQo, QJs, A5s:50', '33-22:50, JTs:50, T9s:50', '44+, A7s+, A9o+, KTs+, KQo, QJs'],
    ['BTN', 'BB', '44+, A8s+, ATo+, KJs+, KQo, A5s:50', '33-22, A7s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K7o, Q5s+, Q9o+, J6s+, J9o+, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s', '33+, A6s+, A8o+, K9s+, KJo+, QTs+, JTs'],
    ['SB', 'BB', '33+, A6s+, A8o+, K9s+, KJo+, QJs, A5s:50', '22, A5s:50, A4s-A2s, A7o-A2o, K8s-K2s, KTo-K5o, QTs-Q3s, Q8o+, J5s+, J8o+, T6s+, T8o+, 95s+, 98o, 85s+, 87o, 75s+, 64s+, 54s, 43s', '22+, A2s+, A5o+, K8s+, KTo+, QTs+, QJo, JTs'],
  ],
  15: [
    ['UTG', 'HJ', 'TT+, AQs+, AKo', '99-66:50, AJs:50, KQs:50', 'JJ+, AQs+, AKo'],
    ['UTG', 'CO', '99+, AQs+, AKo, A5s:25', '88-55:50, AJs-ATs, KQs, QJs:50', 'TT+, AQs+, AQo:50, AKo'],
    ['UTG', 'BTN', '88+, AJs+, AQo+, A5s:25', '77-44:50, ATs-A9s:50, KQs-KJs, QJs, JTs:50', '99+, AJs+, AQo+'],
    ['UTG', 'SB', '88+, AJs+, AQo+, A5s:25', '77-55:50, ATs:50, KQs:50', '99+, AJs+, AQo+'],
    ['UTG', 'BB', '77+, ATs+, AJo+, KQs, A5s:50', '66-22, A9s-A6s, A5s:50, A4s-A2s, ATo-A7o, KJs-K6s, KQo-KTo, Q7s+, QTo+, J7s+, JTo, T7s+, T9o, 96s+, 86s+, 75s+, 65s, 54s', '88+, ATs+, AJo+, KQs'],
    ['HJ', 'CO', '88+, AJs+, AQo+, A5s:25', '77-44:50, ATs-A9s, KQs-KJs, QJs, JTs:50', '99+, AJs+, AQo+'],
    ['HJ', 'BTN', '77+, ATs+, AJo+, KQs, A5s:50', '66-33:50, A9s-A7s, KJs-KTs, QJs-QTs, JTs, T9s:50', '88+, ATs+, AJo+, KQs'],
    ['HJ', 'SB', '77+, ATs+, AJo+, KQs, A5s:50', '66-44:50, A9s:50, KJs, QJs:50', '88+, ATs+, AJo+, KQs'],
    ['HJ', 'BB', '66+, A9s+, ATo+, KJs+, A5s:50', '55-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A5o, KTs-K4s, KQo-K9o, Q6s+, Q9o+, J6s+, J9o+, T7s+, T9o, 96s+, 85s+, 75s+, 65s, 54s', '77+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'BTN', '66+, A9s+, ATo+, KJs+, A5s:50', '55-22:50, A8s-A6s:50, KTs, QJs-QTs, JTs, T9s, 98s:50', '77+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'SB', '66+, A9s+, ATo+, KTs+, KQo, A5s:50', '55-44:50, QJs, JTs:50', '66+, A9s+, ATo+, KJs+, KQo'],
    ['CO', 'BB', '55+, A9s+, ATo+, KJs+, KQo, A5s:50', '44-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A3o, KTs-K3s, KJo-K8o, Q5s+, Q8o+, J6s+, J8o+, T7s+, T8o+, 96s+, 85s+, 75s+, 64s+, 54s, 98o', '66+, A8s+, A9o+, KTs+, KQo, QJs'],
    ['BTN', 'SB', '66+, A8s+, ATo+, KTs+, KQo, QJs, A5s:50', '55-44:50', '55+, A8s+, A9o+, KTs+, KQo, QJs'],
    ['BTN', 'BB', '55+, A9s+, ATo+, KJs+, KQo, A5s:50', '44-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K6o, Q4s+, Q8o+, J5s+, J8o+, T6s+, T8o+, 96s+, 85s+, 75s+, 64s+, 54s, 98o, 87o', '44+, A7s+, A9o+, KTs+, KQo, QJs'],
    ['SB', 'BB', '66+, A9s+, ATo+, KJs+, KQo, A5s:50', '55-22, A8s-A6s, A5s:50, A4s-A2s, A9o-A2o, KTs-K2s, KJo-K6o, Q5s+, Q8o+, J6s+, J8o+, T6s+, T8o+, 96s+, 85s+, 75s+, 64s+, 54s, 98o, 87o', '33+, A5s+, A8o+, K9s+, KJo+, QTs+, JTs'],
  ],
};

// 20 BB supports both small 3-bets and shoves. Final fields belong to the opener's response.
type DeepDefense = [...Defense, smallRaise: string, fourBetShove: string, callSmallRaise: string];
const DEFENSE_20: DeepDefense[] = [
  ['UTG', 'HJ', '99-TT:50, AQs:50', '99-TT:50, 88-66, AQs:50, AJs, KQs', 'QQ+, AKs, AKo, JJ:50', 'JJ+, AKs, AKo, A5s:25', 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs:50'],
  ['UTG', 'CO', '99-TT:50, AQs:50', '99-TT:50, 88-55, AQs:50, AJs-ATs, KQs-KJs, QJs:50', 'QQ+, AKs, AKo, JJ:50', 'JJ+, AKs, AKo, A5s:50', 'QQ+, AKs, AKo', 'JJ-88, AQs-AJs, KQs'],
  ['UTG', 'BTN', 'TT-88:50, AQs:50, AQo:50', 'TT-88:50, 77-44, AQs:50, AJs-ATs, KQs-KTs, QJs, JTs, T9s:50', 'JJ+, AQs+, AKo', 'JJ+, AKs, AKo, A5s:50, A4s:25', 'QQ+, AKs, AKo', 'JJ-88, AQs-AJs, KQs, AQo:50'],
  ['UTG', 'SB', 'TT-88, AQs, AQo:50, AJs:50', '77-66:50, AJs:50, KQs:50', 'JJ+, AQs+, AKo', 'JJ+, AKs, AKo, A5s:50', 'QQ+, AKs, AKo', 'JJ-TT, AQs-AJs, KQs'],
  ['UTG', 'BB', 'TT-77:50, AQo:50, AJs:50', 'TT-77:50, 66-22, AQs:50, AJs:50, ATs-A6s, A5s:50, A4s-A2s, KQs-K6s, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, 54s, AQo:50, AJo-ATo, KTo+, QTo+, JTo, T9o:50', 'JJ+, AQs+, AQo:50, AKo', 'JJ+, AKs, AKo, AQs:50, A5s:50', 'QQ+, AKs, AKo', 'JJ-99, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'CO', 'TT-88:50, AQs:50, AQo:50', 'TT-88:50, 77-55, AQs:50, AJs-ATs, KQs-KJs, QJs, JTs:50', 'JJ+, AQs+, AKo', 'JJ+, AKs, AKo, A5s:50', 'QQ+, AKs, AKo, JJ:50', 'JJ:50, TT-88, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'BTN', 'TT-77:50, AQo:50, AJs:50', 'TT-77:50, 66-33, AQs:50, AJs:50, ATs-A8s, KQs-KTs, QJs-QTs, JTs, T9s, 98s:50, AQo:50', 'JJ+, AQs+, AQo+, TT:50', 'JJ+, AKs, AKo, AQs:50, A5s:50, A4s:50', 'JJ+, AKs, AKo', 'TT-77, AQs-AJs, KQs, QJs:50, AQo:50'],
  ['HJ', 'SB', 'TT-77, AJs-ATs, AQo-AJo:50', '66-55:50, KJs, KQs:50, QJs:50', 'TT+, AQs+, AQo+', 'JJ+, AQs+, AKo, A5s:50, KQs:50', 'JJ+, AKs, AKo', 'TT-88, AQs-AJs, KQs, AQo:50'],
  ['HJ', 'BB', 'TT-66:50, AJs-ATs:50, AQo:50', 'TT-66:50, 55-22, AQs:50, AJs-ATs:50, A9s-A6s, A5s:50, A4s-A2s, KQs:50, KJs-K4s, Q6s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, AQo:50, AJo-A8o, K9o+, Q9o+, J9o+, T9o, 98o', 'TT+, AJs+, AQo+', 'JJ+, AKs, AKo, AQs:50, A5s:50, KQs:50', 'JJ+, AKs, AKo', 'TT-77, AQs-ATs, KQs, AQo'],
  ['CO', 'BTN', 'TT-66:50, AJs-ATs:50, AQo-AJo:50', 'TT-66:50, 55-33, AJs-ATs:50, A9s-A6s:50, KQs:50, KJs-KTs, QJs-QTs, JTs, T9s, 98s, AQo-AJo:50, KQo:50', 'TT+, AJs+, AQo+', 'JJ+, AQs+, AKo, A5s:50, KQs:50', 'TT+, AQs+, AKo, A5s:50', '99-77, AJs-ATs, KQs-KJs, QJs, AQo:50'],
  ['CO', 'SB', 'TT-66, AJs-ATs, AQo-AJo, KQs:50', '55-44:50, A9s:50, KQs:50, KJs-KTs, QJs, JTs:50', '99+, AJs+, AQo+', 'JJ+, AQs+, AKo, A5s:50, A4s:50', 'TT+, AQs+, AKo, AQo:50', '99-77, AJs-ATs, KQs-KJs, QJs, AQo:50'],
  ['CO', 'BB', 'TT-66:50, AJs-ATs:50, AQo-AJo:50', 'TT-66:50, 55-22, AJs-ATs:50, A9s-A6s, A5s:50, A4s-A2s, KQs:50, KJs-K3s, Q4s+, J6s+, T6s+, 95s+, 85s+, 75s+, 64s+, 54s, AQo-AJo:50, ATo-A5o, K8o+, Q8o+, J8o+, T8o+, 98o, 87o:50', '99+, AJs+, AQo+', 'JJ+, AQs+, AKo, A5s:50, KQs:50', 'TT+, AQs+, AKo, AQo:50, A5s:50', '99-66, AJs-ATs, KQs-KJs, QJs, JTs, AQo:50'],
  ['BTN', 'SB', 'JJ:50, TT-44, AQs-ATs, A9s-A7s:50, AQo-ATo, KQs-KTs:50, KQo:50, QJs:50', '33-22:50, A9s-A7s:50, A6s-A2s:50, KJs-KTs:50, JTs', '88+, ATs+, AJo+, KQs', 'QQ+, JJ:50, AKs, AKo, A5s:25, KQs:50', 'TT+, AQs+, AKo, AQo, A5s:50', '99-66, AJs-ATs, KQs-KTs, QJs-QTs, JTs, AJo:50, KQo:50'],
  ['BTN', 'BB', 'TT-55:50, AJs-ATs, AQo-AJo, ATo:50, KJs:50', 'TT-55:50, 44-22, A9s-A6s, A5s-A4s:50, A3s-A2s, KQs:50, KJs:50, KTs-K2s, Q3s+, J5s+, T5s+, 95s+, 85s+, 74s+, 64s+, 53s+, 43s, ATo:50, A9o-A2o, K5o+, Q7o+, J8o+, T8o+, 98o, 87o', '88+, ATs+, AJo+, KQs', 'JJ+, AQs+, AKo, A5s-A4s:50, KQs:50', 'TT+, AQs+, AKo, AQo, A5s:50', '99-55, AJs-ATs, A9s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s, AJo:50, KQo:50'],
  ['SB', 'BB', 'TT-55:50, AJs-ATs, AQo-AJo, ATo:50, KQo:50', 'TT-55:50, 44-22, A9s-A6s, A5s-A4s:50, A3s-A2s, KQs:50, KJs-K2s, Q2s+, J4s+, T5s+, 95s+, 84s+, 74s+, 64s+, 53s+, 43s, ATo:50, A9o-A2o, KQo:50, KJo-K4o, Q7o+, J7o+, T7o+, 97o+, 87o, 76o', '77+, ATs+, AJo+, KQs', 'JJ+, AQs+, AKo, A5s-A4s:50, KQs:50', 'JJ+, AQs+, AKo, AQo, A5s:50', 'TT-88, AJs-ATs, KQs-KJs, KQo:50'],
];

const CALL_20_OPEN_SHOVE: [opener: Position, hero: Position, hands: string][] = [
  ['CO', 'BTN', '99+, AJs+, AQo+'], ['CO', 'SB', '99+, AJs+, AQo+'], ['CO', 'BB', '88+, ATs+, AQo+'],
  ['BTN', 'SB', '77+, ATs+, AJo+, KQs'], ['BTN', 'BB', '66+, A9s+, ATo+, KQs'], ['SB', 'BB', '55+, A8s+, A9o+, KJs+, KQo'],
];

const units = (bb: number) => bb * UNITS_PER_BB;

export function tournamentStackCharts(now: string): Chart[] {
  return ([5, 10, 15, 20] as const).flatMap((depth) => {
    const study = (key: string, name: string, spot: Partial<ChartSpot> & Pick<ChartSpot, 'heroPosition'>,
      moves: { size?: number; hands: string }[], note = '') =>
      makeStudyChart('tournament', depth, name, `${depth}-${key.toLowerCase()}`, spot, moves, now, note);
    const openSize = (position: Position) => position === 'SB' && depth > 5 ? 2.5 : 2;
    const opens = OPENINGS[depth].map(([heroPosition, raises, shoves, limps = '']) => study(`${heroPosition}-open`, `${heroPosition} first in`,
      { heroPosition }, [{ hands: limps }, { size: openSize(heroPosition), hands: raises }, { size: depth, hands: shoves }],
      depth === 5 ? 'First-in practice uses a shove-or-fold strategy.' : ''));
    const openShoves = depth === 20 ? CALL_20_OPEN_SHOVE : CALL_OPEN_SHOVE.map(([opener, hero, five, ten, fifteen]): [Position, Position, string] =>
      [opener, hero, ({ 5: five, 10: ten, 15: fifteen })[depth]]);
    const callOffs = openShoves.map(([villainPosition, heroPosition, hands]) => study(`${heroPosition}-vs-${villainPosition}-jam`,
      `${heroPosition} vs ${villainPosition} shove`, { heroPosition, villainPosition, scenario: 'vs-open', openTo: units(depth) }, [{ hands }]));
    const matchups: (Defense | DeepDefense)[] = depth === 20 ? DEFENSE_20 : DEFENSE[depth];
    const responses = matchups.flatMap(([opener, defender, shove, flat, callOff, small = '', fourBet = '', callSmall = '']) => {
      const openTo = units(openSize(opener));
      const jamTo = defender === 'BB' ? depth - 1 : depth;
      const smallTo = opener === 'SB' ? 6 : defender === 'BB' || defender === 'SB' ? 5.5 : 4.5;
      return [
        study(`${defender}-vs-${opener}`, `${defender} vs ${opener} open`, { heroPosition: defender, villainPosition: opener, scenario: 'vs-open', openTo },
          [{ hands: flat }, { size: smallTo, hands: small }, { size: jamTo, hands: shove }]),
        study(`${opener}-vs-${defender}-3bet-jam`, `${opener} open vs ${defender} 3-bet shove`,
          { heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet', openTo, threeBetTo: units(jamTo) }, [{ hands: callOff }]),
        ...(small ? [study(`${opener}-vs-${defender}-3bet`, `${opener} open vs ${defender} 3-bet`,
          { heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet', openTo, threeBetTo: units(smallTo) },
          [{ hands: callSmall }, { size: depth, hands: fourBet }])] : []),
      ];
    });
    return [...opens, ...callOffs, ...responses];
  });
}
