/**
 * Reference preflop charts: what they are keyed by, how frequencies are
 * stored and validated, how a logged or drilled spot finds its chart, and how
 * an action is graded against a specific chart revision.
 */
import { formatBB } from './money.ts';
import { buildDrillHand, drillActionProblem, type DrillTable } from './drill.ts';
import { BUILT_IN_PRESETS } from './hand.ts';
import { UNITS_PER_BB } from './types.ts';
import { preflopOrder } from './positions.ts';
import { ALL_CLASSES, isHandClass, parseRange, type HandClass } from './range.ts';
import type { Units } from './types.ts';

export type Scenario = 'open' | 'vs-open' | 'vs-3bet';
export const SCENARIOS: Scenario[] = ['open', 'vs-open', 'vs-3bet'];

/** Everything a chart is keyed by. Sizes and depth are in units (1/100 BB). */
export interface ChartSpot {
  gameType: 'cash' | 'tournament';
  tableSize: number;
  heroPosition: string;
  scenario: Scenario;
  /** The opener (vs-open) or the 3-bettor (vs-3bet); null when opening. */
  villainPosition: string | null;
  /** Effective stack depth the chart was built for. */
  depth: Units;
  /** Open size faced (vs-open) or the hero's own open (vs-3bet). */
  openTo: Units | null;
  /** 3-bet size faced (vs-3bet). */
  threeBetTo: Units | null;
}

export type OptionKind = 'fold' | 'call' | 'raise';

export interface ChartOption {
  /** "fold", "call", or "raise:<to>". */
  key: string;
  kind: OptionKind;
  /** Raise-to amount; null for fold and call. */
  to: Units | null;
}

/** Percent per option key; integers that sum to 100. */
export type Frequencies = Record<string, number>;

export interface ChartProvenance {
  kind: 'starter' | 'custom';
  /** Where the numbers came from, shown wherever the chart is used. */
  note: string;
}

export interface Chart {
  id: string;
  formatVersion: 1;
  name: string;
  spot: ChartSpot;
  provenance: ChartProvenance;
  options: ChartOption[];
  frequencies: Record<HandClass, Frequencies>;
  createdAt: string;
  updatedAt: string;
}

/** A chart as stored at one revision. */
export interface ChartRevision {
  chart: Chart;
  revision: number;
  savedAt: string;
  note: string;
}

export const DEPTH_TOLERANCE = 0.1;

export function optionKey(kind: OptionKind, to: Units | null): string {
  return kind === 'raise' ? `raise:${to}` : kind;
}

export function makeOption(kind: OptionKind, to: Units | null = null): ChartOption {
  return { key: optionKey(kind, kind === 'raise' ? to : null), kind, to: kind === 'raise' ? to : null };
}

export function isAllIn(option: ChartOption, spot: ChartSpot): boolean {
  const blinds = BUILT_IN_PRESETS.find((p) => p.settings.game.type === spot.gameType)?.settings.blinds;
  const ante = spot.heroPosition === 'BB' && blinds?.anteType === 'bb' ? blinds.ante : 0;
  return option.kind === 'raise' && option.to !== null && option.to >= Math.max(spot.depth - ante, UNITS_PER_BB);
}

export function optionLabel(option: ChartOption, spot: ChartSpot): string {
  if (option.kind === 'fold') return 'Fold';
  if (option.kind === 'call') return spot.scenario === 'open' ? 'Limp' : 'Call';
  if (isAllIn(option, spot)) return `All-in (${formatBB(option.to ?? 0)})`;
  const verb = spot.scenario === 'open' ? 'Raise' : spot.scenario === 'vs-open' ? '3-bet' : '4-bet';
  return `${verb} to ${formatBB(option.to ?? 0)}`;
}

/** Sorted: fold, call, then raises from small to large. */
export function sortOptions(options: ChartOption[]): ChartOption[] {
  const rank = (o: ChartOption) => (o.kind === 'fold' ? -2 : o.kind === 'call' ? -1 : (o.to ?? 0));
  return [...options].sort((a, b) => rank(a) - rank(b));
}

export function scenarioLabel(s: Scenario): string {
  return s === 'open' ? 'Opening' : s === 'vs-open' ? 'Facing an open' : 'Facing a 3-bet';
}

export function spotLabel(spot: ChartSpot): string {
  const game = `${spot.gameType === 'cash' ? 'Cash' : 'Tournament'} ${spot.tableSize}-max, ${formatBB(spot.depth)}`;
  const bb = (u: Units | null) => formatBB(u ?? 0);
  if (spot.scenario === 'open') return `${game} · ${spot.heroPosition} first in`;
  if (spot.scenario === 'vs-open') return `${game} · ${spot.heroPosition} vs ${spot.villainPosition} open to ${bb(spot.openTo)}`;
  return `${game} · ${spot.heroPosition} opened to ${bb(spot.openTo)}, ${spot.villainPosition} 3-bet to ${bb(spot.threeBetTo)}`;
}

/** Every class folds 100%. */
export function allFold(): Record<HandClass, Frequencies> {
  return Object.fromEntries(ALL_CLASSES.map((c) => [c, { fold: 100 }]));
}

/** Returns the frequency of every option for a class (0 for missing keys). */
export function classFrequencies(chart: Chart, c: HandClass): Frequencies {
  const f = chart.frequencies[c] ?? { fold: 100 };
  return Object.fromEntries(chart.options.map((o) => [o.key, f[o.key] ?? 0]));
}

export function validateSpot(spot: ChartSpot): string[] {
  const errors: string[] = [];
  if (spot.gameType !== 'cash' && spot.gameType !== 'tournament') errors.push('Game type must be cash or tournament');
  if (!Number.isInteger(spot.tableSize) || spot.tableSize < 2 || spot.tableSize > 10) errors.push('Table size must be 2–10');
  if (!spot.heroPosition) errors.push('Choose the hero position');
  if (!Number.isInteger(spot.depth) || spot.depth <= 0) errors.push('Stack depth must be more than 0 BB');
  const order = Number.isInteger(spot.tableSize) && spot.tableSize >= 2 && spot.tableSize <= 10 ? preflopOrder(spot.tableSize) : [];
  const heroAt = order.indexOf(spot.heroPosition);
  if (order.length && heroAt < 0) errors.push(`${spot.heroPosition} is not a position at a ${spot.tableSize}-handed table`);
  if (spot.scenario === 'open') {
    if (spot.villainPosition !== null || spot.openTo !== null || spot.threeBetTo !== null) errors.push('An opening chart has no opponent or sizes');
    if (heroAt === order.length - 1) errors.push('The big blind cannot open: the hand is over if everyone folds to it');
  } else {
    const villainAt = order.indexOf(spot.villainPosition ?? '');
    if (order.length && spot.villainPosition && villainAt < 0) errors.push(`${spot.villainPosition} is not a position at this table`);
    if (heroAt >= 0 && villainAt >= 0 && spot.scenario === 'vs-open' && villainAt > heroAt) errors.push('The opener must act before the hero');
    if (heroAt >= 0 && villainAt >= 0 && spot.scenario === 'vs-3bet' && villainAt < heroAt) errors.push('The 3-bettor must act after the hero');
    if (!spot.villainPosition) errors.push('Choose the opponent position');
    if (spot.villainPosition === spot.heroPosition) errors.push('The opponent must be a different position');
    if (!Number.isInteger(spot.openTo) || (spot.openTo ?? 0) <= 100) errors.push('The open size must be more than 1 BB');
    if (spot.scenario === 'vs-3bet' && (!Number.isInteger(spot.threeBetTo) || (spot.threeBetTo ?? 0) <= (spot.openTo ?? 0))) {
      errors.push('The 3-bet size must be larger than the open');
    }
    if (spot.scenario === 'vs-open' && spot.threeBetTo !== null) errors.push('A chart facing an open has no 3-bet size');
  }
  return errors;
}

export function validateChart(chart: Chart): string[] {
  const errors = validateSpot(chart.spot);
  let table: DrillTable | undefined;
  if (errors.length === 0) {
    try {
      table = buildDrillHand(chart.spot, ['As', 'Kd']);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (!chart.name.trim()) errors.push('Give the chart a name');
  const keys = chart.options.map((o) => o.key);
  if (new Set(keys).size !== keys.length) errors.push('Each action can appear only once');
  if (!chart.options.some((o) => o.kind === 'fold')) errors.push('A chart needs a fold option');
  for (const o of chart.options) {
    if (o.key !== optionKey(o.kind, o.to)) errors.push(`Option ${o.key} does not match its action`);
    if (o.kind === 'raise' && (o.to ?? 0) > chart.spot.depth) {
      errors.push(`The raise is more than the ${formatBB(chart.spot.depth)} stack`);
    } else if (table) {
      const problem = drillActionProblem(table, o);
      if (problem) errors.push(`${optionLabel(o, chart.spot)}: ${problem}`);
    }
  }
  for (const c of ALL_CLASSES) {
    const f = chart.frequencies[c];
    if (!f) {
      errors.push(`${c} has no frequencies`);
      continue;
    }
    let sum = 0;
    for (const [k, v] of Object.entries(f)) {
      if (!keys.includes(k)) errors.push(`${c} uses an action that is not in the chart (${k})`);
      if (!Number.isInteger(v) || v < 0 || v > 100) errors.push(`${c}: ${k} must be a whole percent`);
      sum += v;
    }
    if (sum !== 100) errors.push(`${c} adds up to ${sum}%, not 100%`);
  }
  for (const c of Object.keys(chart.frequencies)) if (!isHandClass(c)) errors.push(`"${c}" is not a hand`);
  return errors.slice(0, 20);
}

/** Builds frequencies from per-option range text; fold gets the remainder. */
export function frequenciesFromRanges(options: ChartOption[], ranges: Record<string, string>): Record<HandClass, Frequencies> {
  const out = allFold();
  for (const [key, text] of Object.entries(ranges)) {
    if (!options.some((o) => o.key === key) || key === 'fold') throw new Error(`Unknown option ${key}`);
    const { weights, errors } = parseRange(text);
    if (errors.length) throw new Error(errors.join('; '));
    for (const [c, w] of weights) {
      const f = out[c];
      f[key] = (f[key] ?? 0) + w;
      f.fold -= w;
      if (f.fold < 0) throw new Error(`${c} adds up to more than 100% (${key})`);
    }
  }
  for (const f of Object.values(out)) if (f.fold === 0) delete f.fold;
  return out;
}

/* ---------------- Matching a spot to a chart ---------------- */

export type SpotQuery = Omit<ChartSpot, 'depth'> & { depth: Units | null };

export interface ChartMatch {
  chart: Chart;
  /** Actual depth minus chart depth (units); 0 when exact. */
  depthDifference: Units | null;
}

/** Same key as the chart, with depth within ±10% of the chart's depth. */
export function matchChart(charts: Chart[], q: SpotQuery): ChartMatch | null {
  const candidates = charts.filter((c) => sameShape(c.spot, q));
  let best: ChartMatch | null = null;
  for (const chart of candidates) {
    if (q.depth === null) continue;
    const diff = q.depth - chart.spot.depth;
    if (Math.abs(diff) > chart.spot.depth * DEPTH_TOLERANCE) continue;
    if (!best || Math.abs(diff) < Math.abs(best.depthDifference ?? 0)) best = { chart, depthDifference: diff };
  }
  return best;
}

function sameShape(s: ChartSpot, q: SpotQuery): boolean {
  return s.gameType === q.gameType && s.tableSize === q.tableSize && s.heroPosition === q.heroPosition &&
    s.scenario === q.scenario && s.villainPosition === q.villainPosition && s.openTo === q.openTo && s.threeBetTo === q.threeBetTo;
}

/** Explains why no chart covers a spot, naming the nearest charts that differ. */
export function uncoveredReason(charts: Chart[], q: SpotQuery): string {
  if (q.depth === null) return 'Stack depth is unknown, so no chart can be matched';
  const sameSpot = charts.filter((c) => c.spot.gameType === q.gameType && c.spot.tableSize === q.tableSize &&
    c.spot.heroPosition === q.heroPosition && c.spot.scenario === q.scenario && c.spot.villainPosition === q.villainPosition);
  if (!sameSpot.length) return 'No chart exists for these positions';
  const sizes = sameSpot.filter((c) => c.spot.openTo === q.openTo && c.spot.threeBetTo === q.threeBetTo);
  if (!sizes.length) {
    const have = [...new Set(sameSpot.map((c) => spotSizes(c.spot)))].join('; ');
    return `No chart for these raise sizes (charts exist for ${have})`;
  }
  const depths = [...new Set(sizes.map((c) => formatBB(c.spot.depth)))].join(', ');
  return `No chart within ±10% of ${formatBB(q.depth)} (charts exist at ${depths})`;
}

function spotSizes(s: ChartSpot): string {
  if (s.scenario === 'vs-open') return `open to ${formatBB(s.openTo ?? 0)}`;
  if (s.scenario === 'vs-3bet') return `open ${formatBB(s.openTo ?? 0)}, 3-bet to ${formatBB(s.threeBetTo ?? 0)}`;
  return 'opening';
}

/* ---------------- Grading ---------------- */

export interface ChosenAction {
  kind: OptionKind;
  to: Units | null;
}

export interface GradedOption {
  key: string;
  label: string;
  frequency: number;
}

export interface Grade {
  handClass: HandClass;
  chosen: ChosenAction;
  chosenLabel: string;
  /** Frequency the chart gives the exact action chosen (0 when not in the chart). */
  chosenFrequency: number;
  /** All chart options for this hand, including 0% ones. */
  options: GradedOption[];
  supported: boolean;
  /** 'action': the chart never takes this action. 'sizing': it raises, but not to this size. */
  departure: 'action' | 'sizing' | null;
  mixed: boolean;
  explanation: string;
}

export function chosenLabel(chosen: ChosenAction, spot: ChartSpot): string {
  return optionLabel(makeOption(chosen.kind, chosen.to), spot);
}

export function gradeAction(chart: Chart, handClass: HandClass, chosen: ChosenAction): Grade {
  const freqs = classFrequencies(chart, handClass);
  const options = sortOptions(chart.options).map((o) => ({ key: o.key, label: optionLabel(o, chart.spot), frequency: freqs[o.key] ?? 0 }));
  const played = options.filter((o) => o.frequency > 0);
  const key = optionKey(chosen.kind, chosen.kind === 'raise' ? chosen.to : null);
  const chosenFrequency = freqs[key] ?? 0;
  const label = chosenLabel(chosen, chart.spot);
  const raisesThisHand = chart.options.some((o) => o.kind === 'raise' && (freqs[o.key] ?? 0) > 0);
  const departure = chosenFrequency > 0 ? null : chosen.kind === 'raise' && raisesThisHand ? 'sizing' : 'action';
  const mix = played.map((o) => `${o.label} ${o.frequency}%`).join(', ');
  let explanation: string;
  if (!departure) {
    explanation = played.length > 1
      ? `Supported. The chart mixes ${handClass}: ${mix}. ${label} is one of the supported actions.`
      : `Supported. The chart plays ${handClass} as ${mix}.`;
  } else if (departure === 'sizing') {
    const sizes = played.filter((o) => o.key.startsWith('raise:')).map((o) => `${o.label} (${o.frequency}%)`).join(', ');
    explanation = `Sizing departure. You chose ${label}, but the chart raises ${handClass} only as ${sizes}. Full chart for this hand: ${mix}.`;
  } else {
    explanation = `Departure. The chart gives ${label} 0% with ${handClass}. It plays: ${mix}.`;
  }
  return { handClass, chosen, chosenLabel: label, chosenFrequency, options, supported: !departure, departure, mixed: played.length > 1, explanation };
}

/** Classes with two or more supported actions. */
export function mixedClasses(chart: Chart): HandClass[] {
  return ALL_CLASSES.filter((c) => Object.values(classFrequencies(chart, c)).filter((v) => v > 0).length > 1);
}
