import { useEffect, useRef, useState } from 'react';

export interface PeriodSeries {
  name: string;
  kind: 'bar' | 'line';
  /** A CSS color, normally a series token such as var(--series-1). */
  color: string;
  values: (number | null)[];
}

const HEIGHT = 220;
const MARGIN = { left: 52, right: 14, top: 12, bottom: 30 };
const BAR_MAX = 24;
const GAP = 2;
const RADIUS = 4;

function niceStep(range: number) {
  const scale = 10 ** Math.floor(Math.log10(range / 4));
  const ratio = range / (4 * scale);
  return (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * scale;
}

/** A bar with a rounded end away from the baseline and a square end on it. */
function barPath(x: number, width: number, y0: number, y1: number) {
  const r = Math.min(RADIUS, width / 2, Math.abs(y1 - y0));
  if (y1 <= y0) {
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + width - r} Q${x + width},${y1} ${x + width},${y1 + r} V${y0} Z`;
  }
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + width - r} Q${x + width},${y1} ${x + width},${y1 - r} V${y0} Z`;
}

/**
 * Values per date period on one axis: bars, lines, or both when they share a unit. Hovering or focusing a period shows
 * every series at that period; a legend names the series when there is more than one.
 */
export function PeriodChart({ title, note, labels, series, format, domain, detail }: {
  title: string;
  note?: string;
  labels: string[];
  series: PeriodSeries[];
  format: (value: number) => string;
  /** A fixed value range, such as 0–100 for percentages. */
  domain?: [number, number];
  /** Extra tooltip lines for a period, such as the sample behind a rate. */
  detail?: (index: number) => string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHover] = useState<number | null>(null);
  // A period hovered before the grouping changed may no longer exist.
  const hover = hovered !== null && hovered < labels.length ? hovered : null;
  useEffect(() => {
    const element = box.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const values = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const hasData = values.length > 0;
  const min = domain ? domain[0] : Math.min(0, ...values);
  const max = domain ? domain[1] : Math.max(0, ...values);
  const step = niceStep((max - min) || 1);
  const low = domain ? min : Math.floor(min / step) * step;
  const high = domain ? max : Math.max(low + step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
  const plotWidth = Math.max(1, width - MARGIN.left - MARGIN.right);
  const plotBottom = HEIGHT - MARGIN.bottom;
  const y = (value: number) => MARGIN.top + (plotBottom - MARGIN.top) * (high - value) / (high - low || 1);
  const band = plotWidth / Math.max(1, labels.length);
  const center = (i: number) => MARGIN.left + band * (i + 0.5);
  const bars = series.filter((s) => s.kind === 'bar');
  const barWidth = Math.max(2, Math.min(BAR_MAX, (band * 0.7 - GAP * (bars.length - 1)) / Math.max(1, bars.length)));
  const baseline = y(Math.max(low, Math.min(high, 0)));
  const labelEvery = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(plotWidth / 70))));
  const hasLine = series.some((s) => s.kind === 'line');

  return (
    <section className="panel period-chart">
      <h2>{title}</h2>
      {note && <p className="muted small">{note}</p>}
      {series.length > 1 && (
        <div className="chart-legend" aria-hidden="true">
          {series.map((s) => (
            <span key={s.name} className="legend-item">
              <span className={s.kind === 'bar' ? 'key-rect' : 'key-line'} style={{ background: s.color }} />{s.name}
            </span>
          ))}
        </div>
      )}
      <div ref={box} className="period-chart-plot" onPointerLeave={() => setHover(null)}>
        {!hasData ? <p className="muted small">No data for this selection yet.</p> : width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${title} by period`}>
            {ticks.map((tick) => (
              <g key={tick}>
                <line className="chart-grid" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} />
                <text className="chart-tick" x={MARGIN.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">{format(tick)}</text>
              </g>
            ))}
            {low < 0 && <line className="chart-zero" x1={MARGIN.left} x2={width - MARGIN.right} y1={baseline} y2={baseline} />}
            {labels.map((label, i) => i % labelEvery === 0 && (
              <text key={label + i} className="chart-tick" x={center(i)} y={plotBottom + 18} textAnchor="middle">{label}</text>
            ))}
            {hover !== null && hasLine && <line className="chart-crosshair" x1={center(hover)} x2={center(hover)} y1={MARGIN.top} y2={plotBottom} />}
            {bars.map((s, b) => s.values.map((value, i) => {
              if (value === null || value === 0) return null;
              const x = center(i) - (bars.length * barWidth + GAP * (bars.length - 1)) / 2 + b * (barWidth + GAP);
              return <path key={`${s.name}-${i}`} d={barPath(x, barWidth, baseline, y(value))} fill={s.color}
                className={hover === i ? 'chart-bar hovered' : 'chart-bar'} />;
            }))}
            {series.filter((s) => s.kind === 'line').map((s) => {
              const segments: string[] = [];
              let open = false;
              s.values.forEach((value, i) => {
                if (value === null) { open = false; return; }
                segments.push(`${open ? 'L' : 'M'}${center(i)},${y(value)}`);
                open = true;
              });
              return (
                <g key={s.name}>
                  <path d={segments.join(' ')} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {s.values.map((value, i) => value === null ? null : (
                    <circle key={i} cx={center(i)} cy={y(value)} r={hover === i ? 5 : 4} fill={s.color} className="chart-dot" />
                  ))}
                </g>
              );
            })}
            {labels.map((label, i) => (
              <rect key={`hit-${i}`} className="chart-hit" x={MARGIN.left + band * i} y={MARGIN.top} width={band} height={plotBottom - MARGIN.top}
                tabIndex={0} aria-label={`${label}: ${series.map((s) => `${s.name} ${s.values[i] === null ? 'none' : format(s.values[i]!)}`).join(', ')}`}
                onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
            ))}
          </svg>
        )}
        {hover !== null && hasData && (
          <div className="chart-tooltip" role="status" style={{ left: Math.min(Math.max(center(hover) - 90, 0), Math.max(0, width - 190)) }}>
            <div className="muted small">{labels[hover]}</div>
            {series.map((s) => (
              <div key={s.name} className="tooltip-row">
                <span className="key-line" style={{ background: s.color }} />
                <strong>{s.values[hover] === null ? '—' : format(s.values[hover]!)}</strong>
                <span className="muted small">{s.name}</span>
              </div>
            ))}
            {detail?.(hover).map((line) => <div key={line} className="muted small">{line}</div>)}
          </div>
        )}
      </div>
    </section>
  );
}
