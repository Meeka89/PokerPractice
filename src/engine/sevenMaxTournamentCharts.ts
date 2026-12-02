import { frequenciesFromRanges, makeOption, stackAfterAnte, type Chart, type ChartSpot } from './charts.ts';
import { makeStudyChart, lowStakesCharts } from './lowStakesCharts.ts';
import { preflopOrder } from './positions.ts';
import { ALL_CLASSES, remainingCalls } from './range.ts';
import { SEVEN_MAX_DEPTHS, SEVEN_MAX_OPENS, SEVEN_MAX_SB_PLAY, type SevenMaxDepth } from './sevenMaxTournamentRanges.ts';
import { tournamentStackCharts } from './tournamentStackCharts.ts';
import { UNITS_PER_BB } from './types.ts';

export const SEVEN_MAX_STUDY_SOURCES = [
  { title: 'Exploit It seven-handed chip-EV opening benchmark', url: 'https://tracker.exploit-it.com/en/strategy/7-max/20-bb/utg-open' },
  { title: 'Exploit It seven-handed BB defense benchmark', url: 'https://tracker.exploit-it.com/en/strategy/7-max/20-bb/bb-vs-utg-open' },
  { title: 'PokerCoaching big-blind-ante push/fold ranges', url: 'https://pokercoaching.com/push-fold-charts/' },
  { title: 'ART/GTO equal-stack 5 BB push/fold with a big-blind ante', url: 'https://artgto.com/mtt-ranges/push-fold/5bb/' },
  { title: 'RangeConverter 20 BB tournament raise and 3-bet charts', url: 'https://rangeconverter.com/downloads/8-max-MTT-20bb-Tournament-Poker-Charts' },
  { title: 'GTO Wizard tournament blind-versus-blind limp defense', url: 'https://blog.gtowizard.com/playing-limped-pots-as-the-bb-in-mtts/' },
  { title: 'Exploit It 7-max 30 BB BB defense and reshoves', url: 'https://tracker.exploit-it.com/en/strategy/7-max/30-bb/bb-vs-btn-open' },
  { title: 'Exploit It 7-max 40 BB BB defense', url: 'https://tracker.exploit-it.com/en/strategy/7-max/40-bb/bb-vs-btn-open' },
  { title: 'Exploit It 7-max 50 BB tournament preflop', url: 'https://tracker.exploit-it.com/en/strategy/7-max/50-bb/utg-open' },
  { title: 'Exploit It 7-max 100 BB tournament preflop', url: 'https://tracker.exploit-it.com/en/strategy/7-max/100-bb/utg-open' },
  { title: 'PokerData deep MTT benchmarks with a 1 BB big-blind ante', url: 'https://pokerdata.io/answers/mtt-opening-ranges-by-stack-depth' },
];

const NOTE = 'Seven-handed study ranges informed by Exploit It’s seven-handed opening and response benchmarks, PokerCoaching and ART/GTO push/fold, and RangeConverter’s short-stack raise trees. LJ is the second seat to act. Some responses adapt the corresponding six-handed position by players left to act.';
const SHOVE_ASSUMPTION = 'This is an illustrative defense against a direct shove at this depth. The first-in chart for this seat uses a small raise.';
const COLD_CALL_NOTE = 'Assumes a single opener and folds so far. Players yet to act can still enter. Recheck the range if the pot is multiway or payouts matter.';

const BB_DEFEND_EARLY = '22+, A2s+, K2s+, Q2s+, J2s+, T4s+, 94s+, 84s+, 74s+, 64s+, 53s+, 43s, 32s:50, A2o+, K5o+, K4o-K2o:50, Q7o+, Q6o:50, J8o+, J7o:50, T8o+, T7o:50, 98o, 97o:50, 87o, 86o:50, 76o, 75o:50, 65o:50, 54o:50';
const BB_DEFEND_LATE = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s, A2o+, K2o+, Q4o+, Q3o-Q2o:50, J6o+, J5o:50, T6o+, T5o:50, 96o+, 95o:50, 86o+, 85o:50, 75o+, 74o:50, 65o, 64o:50, 54o, 53o:50, 43o:50';
const BB_DEFEND_SB = '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 73s+, 63s+, 53s+, 43s, A2o+, K2o+, Q5o+, Q4o-Q3o:50, J7o+, J6o:50, T7o+, T6o:50, 97o+, 96o:50, 86o+, 85o:50, 76o, 75o:50, 65o, 54o:50';

const UTG_FIRST_DEFENSE: Record<SevenMaxDepth, string> = {
  5: '88+, ATs+, AQo+, KQs, AJo:50',
  10: '99+, AQs+, AKo, AJs:50, AQo:50',
  15: 'JJ+, AKs, AKo, AQs:50',
  20: 'JJ:25, TT:25, 99:25, AQs:50, AKo:50',
  25: 'JJ:25, TT:25, AKo:25, AQs:25',
};

// The big blind acts in position postflop after a seven-handed fold-around.
const BLIND_LIMP = {
  10: { size: 3, raise: 'QQ+, AKs, AKo, AQs:50, KQs, QJs:50, JTs:50, K5s:25, 65s:25',
    jam: 'JJ-22, AQs:50, AJs-A2s, AQo-A2o, KJs-K8s:75, KQo-KTo:75, QJs:50, QTs-Q9s:50, JTs:50, T9s:50, 98s:50',
    reraise: 'QQ+, AQs+, AKo, AJs:50, AQo:50, KQs:25' },
  15: { size: 3.5, raise: 'TT+, AJs+, ATs:50, KTs+, QTs+, JTs, AJo+:50, KQo, KJo:50, QJo:50, T9s:50, 98s:50, 65s:50, 54s:50',
    jam: '99-22, ATs:50, A9s-A2s:75, AJo-ATo:50, A9o-A2o:75, K9s-K7s:50, KTo-K8o:50, QTo-Q9o:50, J9s:50, 87s:50, 76s:50',
    reraise: 'QQ+, JJ-TT:50, AQs+, AKo, AQo:50, AJs:50, A5s:25' },
  20: { size: 3.5, raise: '99+, AJs+, ATs:50, KTs+, K9s-K6s:50, QTs+, Q9s-Q8s:50, JTs-J9s, T9s, 98s, 87s:50, 65s:50, 54s:50, AJo+, ATo:50, KTo+, QJo, QTo:50, JTo:50, T9o:25, 76o:25',
    jam: '88-55:75, 44-22:50, A9s-A2s:50, ATo:50, A9o-A2o:50, K9o-K7o:25, 76s:50, 65s:25',
    reraise: 'QQ+, JJ-TT:50, AQs+, AKo, AQo:50, AJs:50, A5s:25' },
  25: { size: 4, raise: '88+, 77-44:50, ATs+, A9s-A2s:50, KTs+, K9s-K5s:75, QTs+, Q9s-Q6s:75, JTs-J8s, T9s-T8s, 98s-97s, 87s, 76s:50, 65s:50, 54s:50, ATo+, A9o-A6o:75, A5o-A2o:50, K9o+, K8o-K7o:50, Q9o+, J9o+, T9o, 98o:50, 76o:25, 94o:25, 83o:25, 72o:25',
    jam: '77-44:25, 33-22:50, A5s-A2s:25, A9o-A2o:25, 76s:25, 65s:25',
    reraise: 'QQ+, JJ:50, AQs+, AKo, AJs:25, A5s:25' },
};
const SB_ISO_CONTINUE = '22+, A2s+, A2o+, K5s+, K4s-K2s:50, K9o+, Q7s+, Q6s-Q5s:50, QTo+, J8s+, J7s:50, JTo, J9o:50, T8s+, T7s:50, T9o:50, 97s+, 86s+, 76s, 75s:50, 65s, 54s:50';

type Move = { size?: number; hands: string };
const units = (bb: number) => bb * UNITS_PER_BB;
const templatePosition = (position: string) => position === 'LJ' ? 'UTG' : position;
const openingSize = (position: string, depth: SevenMaxDepth) => position === 'SB' && depth > 5 ? 2.5 : 2;

function movesFrom(chart: Chart): Move[] {
  return chart.options.filter(({ kind }) => kind !== 'fold').map(({ key, to }) => ({
    size: to === null ? undefined : to / UNITS_PER_BB,
    hands: ALL_CLASSES.flatMap((hand) => {
      const pct = chart.frequencies[hand][key] ?? 0;
      return pct ? [`${hand}:${pct}`] : [];
    }).join(', '),
  }));
}

/** Covers every legal opener/defender pair at the supported training sizes. */
export function sevenMaxTournamentCharts(now: string): Chart[] {
  const positions = preflopOrder(7);
  const templates = [...tournamentStackCharts(now), ...lowStakesCharts(now).filter((c) =>
    c.spot.gameType === 'tournament' && c.spot.depth === 2500)];
  return SEVEN_MAX_DEPTHS.flatMap((depth) => {
    const add = (key: string, name: string, spot: Partial<ChartSpot> & Pick<ChartSpot, 'heroPosition'>, moves: Move[], note = '') =>
      makeStudyChart('tournament', depth, `7-max ${depth} BB · ${name}`, `7max-${depth}-${key.toLowerCase()}`, { tableSize: 7, ...spot }, moves, now,
        [NOTE, note].filter(Boolean).join(' '));
    const openings = SEVEN_MAX_OPENS[depth].map(([heroPosition, small, jam]) => {
      const raises = [{ size: openingSize(heroPosition, depth), hands: small }, { size: depth, hands: jam }];
      const limp = heroPosition === 'SB' && depth > 5 ? remainingCalls(SEVEN_MAX_SB_PLAY, small, jam) : '';
      return add(`${heroPosition}-open`, `${heroPosition} first in`, { heroPosition }, [{ hands: limp }, ...raises],
        depth === 5 ? 'First-in study uses shove or fold.' : '');
    });
    const getTemplate = (at: SevenMaxDepth, scenario: ChartSpot['scenario'], hero: string, villain: string, open: number, raise?: number) =>
      templates.find(({ spot }) => spot.depth === units(at) && spot.scenario === scenario &&
        spot.heroPosition === hero && spot.villainPosition === villain && spot.openTo === units(open) &&
        spot.threeBetTo === (raise === undefined ? null : units(raise)));

    const pairs = positions.slice(0, -1).flatMap((opener, i) => positions.slice(i + 1).flatMap((defender) => {
      const openSize = openingSize(opener, depth);
      const openTo = units(openSize);
      const jamSize = defender === 'BB' ? depth - 1 : depth;
      const templateOpener = templatePosition(opener);
      const templateDefender = defender === 'LJ' ? 'HJ' : defender;
      const smallDefense = getTemplate(depth, 'vs-open', templateDefender, templateOpener, openSize)!;
      let defenseMoves = movesFrom(smallDefense);
      if (opener === 'UTG' && defender === 'LJ') {
        defenseMoves = [{ size: jamSize, hands: UTG_FIRST_DEFENSE[depth] }];
        if (depth >= 20) {
          defenseMoves.unshift({ size: depth === 20 ? 4.5 : 5,
            hands: depth === 20 ? 'QQ+, JJ:75, AKs, AKo:50, AQs:25, A5s:50' : 'QQ+, JJ:50, AKs, AKo:75, AQs:50, A5s:50' });
        }
        if (depth >= 15) defenseMoves.unshift({ hands: remainingCalls('JJ-77:50, AQs-AJs:50, KQs:50', ...defenseMoves.map((m) => m.hands)) });
      }
      if (defender === 'BB' && depth >= 15) {
        const range = opener === 'SB' ? BB_DEFEND_SB : i <= 1 ? BB_DEFEND_EARLY : BB_DEFEND_LATE;
        const call = defenseMoves.find((m) => m.size === undefined);
        const hands = remainingCalls(range, ...defenseMoves.filter((m) => m.size !== undefined).map((m) => m.hands));
        if (call) call.hands = hands;
        else defenseMoves.unshift({ hands });
      }
      const vsOpen = { heroPosition: defender, villainPosition: opener, scenario: 'vs-open' as const };
      const vsThreeBet = { heroPosition: opener, villainPosition: defender, scenario: 'vs-3bet' as const, openTo };
      const jamTemplate = getTemplate(depth, 'vs-open', templateDefender, templateOpener, depth);
      const earlyJamCall = i <= 1 ? defender === 'BB' ? '88+, ATs+, AJo+, KQs' : 'TT+, AQs+, AKo'
        : defender === 'BB' ? '66+, A9s+, ATo+, KQs' : '88+, ATs+, AJo+, KQs';
      const hasOpenJam = SEVEN_MAX_OPENS[depth][i][2] !== '';
      const jamCalls = jamTemplate ? movesFrom(jamTemplate) : [{ hands: earlyJamCall }];
      if (opener === 'UTG' && defender === 'LJ') jamCalls[0].hands =
        depth === 5 ? '88+, ATs+, AJo+, KQs' : depth === 10 ? '99+, AQs+, AQo+' : 'TT+, AQs+, AKo';
      const jamResponse = getTemplate(depth, 'vs-3bet', templateOpener, templateDefender, openSize, jamSize);
      const standard = [
        add(`${defender}-vs-${opener}`, `${defender} vs ${opener} open`, { ...vsOpen, openTo }, defenseMoves, COLD_CALL_NOTE),
        add(`${defender}-vs-${opener}-jam`, `${defender} vs ${opener} open shove`, { ...vsOpen, openTo: units(depth) }, jamCalls,
          [COLD_CALL_NOTE, hasOpenJam ? '' : SHOVE_ASSUMPTION].filter(Boolean).join(' ')),
        add(`${opener}-vs-${defender}-3bet-jam`, `${opener} vs ${defender} 3-bet shove`,
          { ...vsThreeBet, threeBetTo: units(jamSize) }, jamResponse ? movesFrom(jamResponse) :
            [{ hands: i <= 1 ? 'JJ+, AQs+, AKo' : 'TT+, AJs+, AQo+' }],
          defenseMoves.some((m) => m.size === jamSize) ? '' : 'Practice against a tight, isolated reshove. The matching defense chart uses a smaller 3-bet.'),
      ];
      if (depth < 20) return standard;
      const smallRaise = defenseMoves.find((m) => m.size !== undefined && m.size < jamSize)?.size;
      const template25 = getTemplate(25, 'vs-open', templateDefender, templateOpener, openSize);
      const fallbackSize = template25?.options.find((o) => o.kind === 'raise' && o.to !== null &&
        o.to < stackAfterAnte(template25.spot, templateDefender))?.to;
      const threeBet = smallRaise ?? ((fallbackSize ?? units(5.5)) / UNITS_PER_BB);
      const response = getTemplate(depth, 'vs-3bet', templateOpener, templateDefender, openSize, threeBet) ??
        getTemplate(25, 'vs-3bet', templateOpener, templateDefender, openSize, threeBet);
      return [...standard, add(`${opener}-vs-${defender}-3bet`, `${opener} vs ${defender} small 3-bet`,
        { ...vsThreeBet, threeBetTo: units(threeBet) }, response ? movesFrom(response).map((move) =>
          move.size === undefined ? move : { ...move, size: depth }) :
          [{ hands: 'JJ-77, AQs-ATs, AQo, KQs, QJs:50' }, { size: depth, hands: 'QQ+, AKs, AKo' }],
        smallRaise ? '' : 'Practice against this additional small 3-bet size.')];
    }));
    if (depth === 5) return [...openings, ...pairs];
    const { size, raise, jam, reraise } = BLIND_LIMP[depth];
    const blindBattle = [
      add('bb-vs-sb-limp', 'BB vs SB limp', { heroPosition: 'BB', villainPosition: 'SB', scenario: 'vs-limp' },
        [{ size, hands: raise }, { size: depth - 1, hands: jam }]),
      add('sb-vs-bb-iso', 'SB vs BB isolation raise', { heroPosition: 'SB', villainPosition: 'BB', scenario: 'vs-iso', threeBetTo: units(size) },
        [{ hands: remainingCalls(SB_ISO_CONTINUE, reraise) }, { size: depth, hands: reraise }]),
      add('sb-vs-bb-iso-jam', 'SB vs BB isolation shove', { heroPosition: 'SB', villainPosition: 'BB', scenario: 'vs-iso', threeBetTo: units(depth - 1) },
        [{ hands: '88+, A8s+, ATo+, KQs' }]),
    ];
    return [...openings, ...pairs, ...blindBattle];
  });
}

/** Installs the derived calls that close preflop action. */
export function withSevenMaxCallRanges(charts: Chart[], calls: Readonly<Record<string, string>>): Chart[] {
  return charts.map((chart) => {
    const range = calls[chart.id];
    if (!range) return chart;
    const options = [makeOption('fold'), makeOption('call')];
    return { ...chart, options, frequencies: frequenciesFromRanges(options, { call: range }),
      provenance: { ...chart.provenance, note: chart.provenance.note +
        ' Calls close the action and use blocker-weighted showdown equity against the modeled shove with the actual blind and ante posts. Folded cards remain unknown. Preflop equity, preflop-equity.json: George Li, georgelipoker.com, CC BY 4.0.' } };
  });
}
