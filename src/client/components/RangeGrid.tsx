import { useEffect, useRef } from 'react';
import { isAllIn, optionLabel, sortOptions, type Chart, type ChartOption, type ChartSpot, type Frequencies } from '../../engine/charts.ts';
import { ALL_CLASSES, comboCount, type HandClass } from '../../engine/range.ts';

export interface OptionStyle {
  key: string;
  label: string;
  /** Letter shown in cells and the legend so actions never rely on color alone. */
  short: string;
  color: string;
}

const RAISE_COLORS = ['#f08c3a', '#e04848', '#b061f0', '#ff5fa8'];
export const FOLD_COLOR = '#4a5363';
export const CALL_COLOR = '#2fa36b';

/** Stable colors and letters per chart option. */
export function optionStyles(options: ChartOption[], spot: ChartSpot): OptionStyle[] {
  const sorted = sortOptions(options);
  const raises = sorted.filter((o) => o.kind === 'raise' && !isAllIn(o, spot));
  return sorted.map((o) => {
    const label = optionLabel(o, spot);
    if (o.kind === 'fold') return { key: o.key, label, short: 'F', color: FOLD_COLOR };
    if (o.kind === 'check') return { key: o.key, label, short: 'X', color: '#4c84a8' };
    if (o.kind === 'call') return { key: o.key, label, short: spot.scenario === 'open' ? 'L' : 'C', color: CALL_COLOR };
    if (isAllIn(o, spot)) return { key: o.key, label, short: 'A', color: '#b061f0' };
    const i = raises.indexOf(o);
    return { key: o.key, label, short: raises.length > 1 ? `R${i + 1}` : 'R', color: RAISE_COLORS[i % RAISE_COLORS.length] };
  });
}

/** Stacked horizontal bar for a frequency mix. */
export function mixBackground(styles: OptionStyle[], freqs: Frequencies): string {
  let at = 0;
  const stops: string[] = [];
  for (const s of styles) {
    const f = freqs[s.key] ?? 0;
    if (f <= 0) continue;
    stops.push(`${s.color} ${at}% ${at + f}%`);
    at += f;
  }
  if (!stops.length) return 'transparent';
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

/** Short text like "R50 C50" for the actions other than fold (fold-only cells stay blank). */
export function mixText(styles: OptionStyle[], freqs: Frequencies): string {
  const parts = styles.filter((s) => s.short !== 'F' && (freqs[s.key] ?? 0) > 0).map((s) => (freqs[s.key] === 100 ? s.short : `${s.short}${freqs[s.key]}`));
  return parts.join(' ');
}

/** Share of all 1326 combos for each option. */
export function comboShares(chart: Chart): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const c of ALL_CLASSES) {
    for (const [k, v] of Object.entries(chart.frequencies[c] ?? {})) totals[k] = (totals[k] ?? 0) + (comboCount(c) * v) / 100;
  }
  return Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, (v / 1326) * 100]));
}

export interface CellView {
  background: string;
  text: string;
  title: string;
  dim?: boolean;
}

interface GridProps {
  cell: (c: HandClass) => CellView;
  selected?: Set<HandClass>;
  highlight?: HandClass | null;
  /** Called on mouse down; `adding` is true while the mouse is held and dragged across cells. */
  onCell?: (c: HandClass, how: { dragging: boolean; additive: boolean }) => void;
  label: string;
}

/** The 13×13 starting-hand grid: pairs on the diagonal, suited above, offsuit below. */
export function RangeGrid({ cell, selected, highlight, onCell, label }: GridProps) {
  const dragging = useRef(false);
  useEffect(() => {
    const up = () => (dragging.current = false);
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);
  return (
    <div className="range-grid" role="grid" aria-label={label} onMouseLeave={() => (dragging.current = false)}>
      {ALL_CLASSES.map((c) => {
        const v = cell(c);
        return (
          <button
            type="button"
            key={c}
            role="gridcell"
            aria-label={`${c}: ${v.title}`}
            aria-selected={selected?.has(c) ?? false}
            title={`${c} — ${v.title}`}
            className={`grid-cell ${selected?.has(c) ? 'selected' : ''} ${highlight === c ? 'highlight' : ''} ${v.dim ? 'dim' : ''}`}
            style={{ background: v.background }}
            onMouseDown={(e) => {
              if (e.button !== 0 || !onCell) return;
              e.preventDefault();
              dragging.current = true;
              onCell(c, { dragging: false, additive: e.shiftKey || e.ctrlKey || e.metaKey });
            }}
            onMouseEnter={() => dragging.current && onCell?.(c, { dragging: true, additive: true })}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && onCell) {
                e.preventDefault();
                onCell(c, { dragging: false, additive: e.shiftKey || e.ctrlKey });
              }
            }}
          >
            <span className="cell-hand">{c}</span>
            <span className="cell-mix">{v.text}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Legend({ styles, shares }: { styles: OptionStyle[]; shares?: Record<string, number> }) {
  return (
    <div className="legend" aria-label="Action legend">
      {styles.map((s) => (
        <span key={s.key} className="legend-item">
          <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
          <strong>{s.short}</strong> {s.label}
          {shares && <span className="muted"> · {(shares[s.key] ?? 0).toFixed(1)}% of hands</span>}
        </span>
      ))}
    </div>
  );
}
