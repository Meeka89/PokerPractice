/**
 * Illustrative starter charts, seeded into a new database as revision 1.
 * They are hand-written approximations for practice, not solver output, and
 * every chart says so in its provenance. The player is expected to edit them.
 */
import { frequenciesFromRanges, makeOption, type Chart, type ChartOption, type ChartSpot } from './charts.ts';

export const STARTER_NOTE =
  'Illustrative starter range written for this app. It is a rough approximation, not solver output. Edit it to match your own study.';

interface StarterSpec {
  id: string;
  name: string;
  spot: ChartSpot;
  options: ChartOption[];
  /** Range text per non-fold option key; ":50" marks a 50% mix. Fold gets the rest. */
  ranges: Record<string, string>;
}

const BB = 100;
const cash = (heroPosition: string, rest: Partial<ChartSpot>): ChartSpot => ({
  gameType: 'cash', tableSize: 6, heroPosition, scenario: 'open', villainPosition: null, depth: 100 * BB, openTo: null, threeBetTo: null, ...rest,
});
const mtt = (heroPosition: string, rest: Partial<ChartSpot>): ChartSpot => ({
  gameType: 'tournament', tableSize: 6, heroPosition, scenario: 'open', villainPosition: null, depth: 25 * BB, openTo: null, threeBetTo: null, ...rest,
});
const F = makeOption('fold');
const C = makeOption('call');
const R = (bb: number) => makeOption('raise', Math.round(bb * BB));

const SPECS: StarterSpec[] = [
  // ---------- Cash, 6-max, 100 BB ----------
  {
    id: 'starter-cash-utg-open', name: 'UTG open', spot: cash('UTG', {}), options: [F, R(2.5)],
    ranges: { 'raise:250': '33+, 22:50, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s:50, 65s:50, ATo+, KJo+, QJo:50' },
  },
  {
    id: 'starter-cash-hj-open', name: 'HJ open', spot: cash('HJ', {}), options: [F, R(2.5)],
    ranges: { 'raise:250': '22+, A2s+, K8s+, Q9s+, J9s+, T8s+, 97s+, 86s+, 76s, 65s, 54s:50, A9o+, KTo+, QTo+, JTo' },
  },
  {
    id: 'starter-cash-co-open', name: 'CO open', spot: cash('CO', {}), options: [F, R(2.5)],
    ranges: { 'raise:250': '22+, A2s+, K5s+, Q8s+, J8s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A7o+, A5o:50, K9o+, Q9o+, J9o+, T9o' },
  },
  {
    id: 'starter-cash-btn-open', name: 'BTN open', spot: cash('BTN', {}), options: [F, R(2.5)],
    ranges: { 'raise:250': '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s:50, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o, 87o:50, 76o:50' },
  },
  {
    id: 'starter-cash-sb-open', name: 'SB first in', spot: cash('SB', {}), options: [F, C, R(3)],
    ranges: {
      'raise:300': '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A5o+, K9o+, QTo+, JTo',
      call: 'K5s-K2s:50, Q7s-Q5s:50, J7s:50, 86s:50, 65s:50, 54s:50, A4o-A2o:50, K8o:50, Q9o:50',
    },
  },
  {
    id: 'starter-cash-btn-vs-co', name: 'BTN vs CO open', spot: cash('BTN', { scenario: 'vs-open', villainPosition: 'CO', openTo: 250 }), options: [F, C, R(8)],
    ranges: {
      'raise:800': 'QQ+, AKs, AKo, A5s, A4s, TT:50, AQs:50, KJs:50, AJo:50, A3s:50, 76s:50',
      call: 'JJ, TT:50, 99-22, AQs:50, AJs-ATs, KQs, KJs:50, KTs, QJs, QTs, JTs, T9s, 98s, 87s, 76s:50, 65s, AQo, AJo:50, KQo',
    },
  },
  {
    id: 'starter-cash-co-vs-hj', name: 'CO vs HJ open', spot: cash('CO', { scenario: 'vs-open', villainPosition: 'HJ', openTo: 250 }), options: [F, C, R(7.5)],
    ranges: {
      'raise:750': 'TT+, AQs+, AKo, AJs:50, KQs:50, A5s:50, AQo:50',
      call: '99-66, AJs:50, ATs, KQs:50, KJs, QJs, JTs, T9s, 98s:50, AQo:50',
    },
  },
  {
    id: 'starter-cash-sb-vs-btn', name: 'SB vs BTN open', spot: cash('SB', { scenario: 'vs-open', villainPosition: 'BTN', openTo: 250 }), options: [F, C, R(11)],
    ranges: {
      'raise:1100': 'TT+, AQs+, AKo, AQo, AJs-ATs, KQs, A5s-A4s, 99:50, 88:50, KJs:50, QJs:50, JTs:50, AJo:50, KQo:50',
      call: '99:50, 88:50, 77-55:50, KJs:50, QJs:50, JTs:50, T9s:50, 98s:50',
    },
  },
  {
    id: 'starter-cash-bb-vs-btn', name: 'BB vs BTN open', spot: cash('BB', { scenario: 'vs-open', villainPosition: 'BTN', openTo: 250 }), options: [F, C, R(11)],
    ranges: {
      'raise:1100': 'QQ+, AKs, AKo, A5s-A3s, K9s:50, Q9s:50, J9s:50, AJo:50, KQo:50, 65s:50',
      call: 'JJ-22, AQs-A6s, A2s, KQs-KTs, K9s:50, K8s-K2s, QJs-QTs, Q9s:50, Q8s-Q5s, JTs, J9s:50, J8s-J7s, T9s-T7s, 98s-96s, 87s-85s, 76s-75s, 65s:50, 64s, 54s, 53s, 43s, AQo, AJo:50, ATo-A2o, KJo-K8o, KQo:50, QJo-Q9o, JTo-J9o, T9o-T8o, 98o, 87o',
    },
  },
  {
    id: 'starter-cash-bb-vs-co', name: 'BB vs CO open', spot: cash('BB', { scenario: 'vs-open', villainPosition: 'CO', openTo: 250 }), options: [F, C, R(11)],
    ranges: {
      'raise:1100': 'QQ+, AKs, AKo, A5s-A4s, JJ:50, AQs:50, KTs:50',
      call: 'JJ:50, TT-22, AQs:50, AJs-A6s, A3s-A2s, KQs-KJs, KTs:50, K9s-K6s, QJs-Q8s, JTs-J8s, T9s-T7s, 98s-97s, 87s-86s, 76s-75s, 65s-64s, 54s, AQo-ATo, A9o:50, KQo-KTo, QJo-QTo, JTo',
    },
  },
  {
    id: 'starter-cash-co-vs-btn-3bet', name: 'CO open vs BTN 3-bet',
    spot: cash('CO', { scenario: 'vs-3bet', villainPosition: 'BTN', openTo: 250, threeBetTo: 800 }), options: [F, C, R(20)],
    ranges: {
      'raise:2000': 'QQ+, AKs, AKo, A5s:50, A4s:50',
      call: 'JJ-99, 88:50, AQs-AJs, ATs:50, KQs, KJs:50, QJs, JTs, T9s:50, AQo:50',
    },
  },
  {
    id: 'starter-cash-btn-vs-bb-3bet', name: 'BTN open vs BB 3-bet',
    spot: cash('BTN', { scenario: 'vs-3bet', villainPosition: 'BB', openTo: 250, threeBetTo: 1100 }), options: [F, C, R(24)],
    ranges: {
      'raise:2400': 'QQ+, AKs, AKo, JJ:50, A5s:50, A4s:50',
      call: 'JJ:50, TT-55, AQs-ATs, A9s-A6s:50, KQs-KTs, QJs-QTs, JTs, T9s, 98s, 87s, 76s, 65s, AQo, AJo:50, KQo:50',
    },
  },

  // ---------- Tournament, 6-max, 25 BB, 1 BB big-blind ante ----------
  {
    id: 'starter-mtt-utg-open', name: 'UTG open', spot: mtt('UTG', {}), options: [F, R(2)],
    ranges: { 'raise:200': '33+, 22:50, A2s+, K9s+, QTs+, JTs, T9s:50, ATo+, KJo+' },
  },
  {
    id: 'starter-mtt-hj-open', name: 'HJ open', spot: mtt('HJ', {}), options: [F, R(2)],
    ranges: { 'raise:200': '22+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s:50, A8o+, KTo+, QJo' },
  },
  {
    id: 'starter-mtt-co-open', name: 'CO open', spot: mtt('CO', {}), options: [F, R(2)],
    ranges: { 'raise:200': '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 98s, 87s:50, A5o+, K9o+, QTo+, JTo' },
  },
  {
    id: 'starter-mtt-btn-open', name: 'BTN open', spot: mtt('BTN', {}), options: [F, R(2)],
    ranges: { 'raise:200': '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, A2o+, K8o+, Q9o+, J9o+, T9o' },
  },
  {
    id: 'starter-mtt-sb-open', name: 'SB first in', spot: mtt('SB', {}), options: [F, C, R(2.5), R(25)],
    ranges: {
      'raise:2500': '88-22, A9s-A2s, ATo-A2o, K9s-K5s:50, KJo-KTo:50, QTs:50, JTs:50',
      'raise:250': '99+, ATs+, KQs, KJs, AJo+, KQo',
      call: 'K9s-K5s:50, KJo-KTo:50, QTs:50, JTs:50, Q9s-Q6s:50, J9s-J7s:50, T8s-T7s:50, 98s:50, 87s:50, 76s:50, K9o-K7o:50, QJo-Q9o:50, JTo-J9o:50',
    },
  },
  {
    id: 'starter-mtt-bb-vs-btn', name: 'BB vs BTN open', spot: mtt('BB', { scenario: 'vs-open', villainPosition: 'BTN', openTo: 200 }), options: [F, C, R(24)],
    ranges: {
      'raise:2400': '88+, AJs+, AQo+, 77:50, A5s-A4s:50, KQs:50',
      call: '77:50, 66-22, ATs-A6s, A5s-A4s:50, A3s-A2s, KQs:50, KJs-K2s, Q2s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, AJo-A2o, K5o+, Q8o+, J8o+, T8o+, 98o, 87o',
    },
  },
  {
    id: 'starter-mtt-sb-vs-btn', name: 'SB vs BTN open', spot: mtt('SB', { scenario: 'vs-open', villainPosition: 'BTN', openTo: 200 }), options: [F, C, R(25)],
    ranges: {
      'raise:2500': '22+, A2s+, A7o+, KTs+, KQo, QJs:50, JTs:50',
      call: 'QJs:50, JTs:50, KJo:50',
    },
  },
  {
    id: 'starter-mtt-btn-vs-co', name: 'BTN vs CO open', spot: mtt('BTN', { scenario: 'vs-open', villainPosition: 'CO', openTo: 200 }), options: [F, C, R(25)],
    ranges: {
      'raise:2500': '55+, A9s+, ATo+, KQs, A5s:50',
      call: '44-22:50, A8s-A6s:50, KJs-KTs, QJs, JTs, T9s:50, KQo:50',
    },
  },
];

export function starterCharts(now: string): Chart[] {
  return SPECS.map((s) => ({
    id: s.id,
    formatVersion: 1,
    name: s.name,
    spot: s.spot,
    provenance: { kind: 'starter', note: STARTER_NOTE },
    options: s.options,
    frequencies: frequenciesFromRanges(s.options, s.ranges),
    createdAt: now,
    updatedAt: now,
  }));
}
