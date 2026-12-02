import { useEffect, useRef, useState } from 'react';

export interface GraphPoint {
  actual: number;
  adjusted: number | null;
}

const LEFT = 62;
const RIGHT = 22;
const TOP = 22;
const HEIGHT = 320;
const BOTTOM = HEIGHT - 48;
const yLabel = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, notation: 'compact' });

function stepSize(range: number) {
  const scale = 10 ** Math.floor(Math.log10(range / 5));
  return (range / (5 * scale) <= 1 ? 1 : range / (5 * scale) <= 2 ? 2 : range / (5 * scale) <= 5 ? 5 : 10) * scale;
}

export function PracticeGraph({ points, selected, adjusted, axisLabel, onSelect, onOpen }: {
  points: GraphPoint[];
  selected: number;
  adjusted: boolean;
  axisLabel: string;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const plotWidth = Math.max(1, width - LEFT - RIGHT);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !width) return;
    const context = element.getContext('2d');
    if (!context) return;
    const scale = window.devicePixelRatio || 1;
    element.width = Math.round(width * scale);
    element.height = Math.round(HEIGHT * scale);
    context.scale(scale, scale);
    const style = getComputedStyle(element);
    const actualColor = style.getPropertyValue('--accent').trim();
    const adjustedColor = style.getPropertyValue('--warn').trim();
    const border = style.getPropertyValue('--border').trim();
    const muted = style.getPropertyValue('--muted').trim();
    const bounds = points.reduce(({ min, max }, point) => {
      const ev = adjusted ? point.adjusted ?? point.actual : point.actual;
      return { min: Math.min(min, point.actual, ev), max: Math.max(max, point.actual, ev) };
    }, { min: 0, max: 0 });
    const step = stepSize(bounds.max - bounds.min || 2);
    const low = Math.floor(bounds.min / step) || (bounds.max === 0 ? -1 : 0);
    const high = Math.ceil(bounds.max / step) || (bounds.min === 0 ? 1 : 0);
    const x = (number: number) => LEFT + plotWidth * number / points.length;
    const y = (value: number) => BOTTOM - (value / step - low) * (BOTTOM - TOP) / (high - low);
    const stroke = (color: string, ax: number, ay: number, bx: number, by: number) => {
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(ax, ay);
      context.lineTo(bx, by);
      context.stroke();
    };
    context.font = '12px system-ui';
    context.fillStyle = muted;
    context.textAlign = 'left';
    context.fillText(axisLabel, LEFT, 13);
    context.textAlign = 'right';
    for (let tick = low; tick <= high; tick++) {
      const position = y(tick * step);
      stroke(tick === 0 ? muted : border, LEFT, position, x(points.length), position);
      context.fillText(yLabel.format(tick * step), LEFT - 8, position + 4);
    }
    const ticks = Math.min(5, points.length);
    context.textAlign = 'center';
    for (let tick = 0; tick <= ticks; tick++) {
      const hand = Math.round(tick * points.length / ticks);
      context.fillText(String(hand), x(hand), BOTTOM + 18);
    }
    context.fillText('Completed hands', LEFT + plotWidth / 2, HEIGHT - 8);
    stroke(muted, x(selected + 1), TOP, x(selected + 1), BOTTOM);

    function plot(key: keyof GraphPoint, color: string, dash: number[]) {
      if (!context) return;
      context.lineWidth = 2.5;
      context.strokeStyle = color;
      context.setLineDash(dash);
      context.beginPath();
      context.moveTo(x(0), y(0));
      points.forEach((point, index) => context.lineTo(x(index + 1), y(point[key] ?? point.actual)));
      context.stroke();
      context.setLineDash([]);
      const value = points[selected][key] ?? points[selected].actual;
      context.fillStyle = color;
      context.beginPath();
      context.arc(x(selected + 1), y(value), 4, 0, 2 * Math.PI);
      context.fill();
    }
    plot('actual', actualColor, []);
    if (adjusted) plot('adjusted', adjustedColor, [7, 4]);
  }, [width, plotWidth, points, selected, adjusted, axisLabel]);

  function pointAt(clientX: number, clientY: number) {
    const rect = canvas.current!.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < LEFT || x > width - RIGHT + 8 || y < TOP - 8 || y > BOTTOM + 8) return null;
    return Math.max(0, Math.min(points.length - 1, Math.round((x - LEFT) * points.length / plotWidth) - 1));
  }

  return <canvas ref={canvas} className="practice-graph" role="img" aria-label={`Cumulative ${axisLabel} by completed practice hand`}
    onPointerMove={({ clientX, clientY }) => {
      const index = pointAt(clientX, clientY);
      if (index !== null) onSelect(index);
    }} onClick={({ clientX, clientY }) => {
      const index = pointAt(clientX, clientY);
      if (index !== null) onOpen(index);
    }} />;
}
