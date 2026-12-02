import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { TableState } from '../../engine/replay.ts';
import type { MaybeCard, Units } from '../../engine/types.ts';
import { CardFace } from './CardPicker.tsx';

const SPEEDS = [
  { label: 'Off', rate: 0 }, { label: 'Slow', rate: 0.33 }, { label: 'Normal', rate: 1 },
  { label: 'Fast', rate: 1.5 }, { label: 'Turbo', rate: 2.4 },
];
const SPEED_KEY = 'poker-table-animation-speed';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const AnimationPreference = createContext({ index: 3, rate: 1.5, select: (_index: number) => {} });

export function TableMotionProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<number | null>(() => {
    try {
      const value = localStorage.getItem(SPEED_KEY);
      if (value !== null && /^\d$/.test(value) && SPEEDS[Number(value)]) return Number(value);
    } catch {
      // A browser with storage disabled can still change the speed for this session.
    }
    return null;
  });
  const [reduced, setReduced] = useState(() => window.matchMedia(REDUCED_MOTION).matches);
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION);
    const changed = () => setReduced(query.matches);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  const index = saved ?? (reduced ? 0 : 3);
  const select = (value: number) => {
    setSaved(value);
    try { localStorage.setItem(SPEED_KEY, String(value)); } catch { /* Session preference still applies. */ }
  };
  return <AnimationPreference.Provider value={{ index, rate: SPEEDS[index].rate, select }}>{children}</AnimationPreference.Provider>;
}

export function AnimationSpeedControl() {
  const { index, select } = useContext(AnimationPreference);
  return <label className="animation-speed">
    <span>Animation speed</span>
    <input type="range" min={0} max={SPEEDS.length - 1} step={1} value={index} aria-label="Animation speed"
      aria-valuetext={SPEEDS[index].label} onChange={(event) => select(Number(event.target.value))} />
    <output>{SPEEDS[index].label}</output>
  </label>;
}

export const useAnimationRate = () => useContext(AnimationPreference).rate;

export function TableCard({ slot, card, hidden = false, small = false }: {
  slot: string; card: MaybeCard | undefined; hidden?: boolean; small?: boolean;
}) {
  return <span className="table-card" data-card-slot={slot} data-card-face={hidden ? 'back' : card ?? 'unknown'}>
    <span className="table-card-turn">
      <CardFace card={hidden ? undefined : card} hidden={hidden} small={small} />
      {!hidden && card && <span className="table-card-cover" aria-hidden="true"><CardFace card={undefined} hidden small={small} /></span>}
    </span>
  </span>;
}

type AnimationPlayer = (element: HTMLElement, frames: Keyframe[], duration: number, delay?: number) => Animation;
const DEAL_TIME = 80;
const DEAL_GAP = 10;
const FLIP_TIME = 125;

export const holeDealTime = (seats: number) => 2 * seats * (DEAL_TIME + DEAL_GAP) + FLIP_TIME;
export const boardDealTime = (cards: number) => cards * (DEAL_TIME + FLIP_TIME + DEAL_GAP);

const flight = [{ transform: 'translate(var(--from-x), var(--from-y)) scale(.7)', opacity: 0 },
  { opacity: 1, offset: 0.22 }, { transform: 'translate(0, 0) scale(1)', opacity: 1 }];

function turnCard(card: HTMLElement, play: AnimationPlayer, delay: number) {
  const turn = card.querySelector<HTMLElement>('.table-card-turn');
  const cover = card.querySelector<HTMLElement>('.table-card-cover');
  if (!turn || !cover) return;
  play(turn, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.07)' }, { transform: 'scaleX(1)' }], FLIP_TIME, delay);
  play(cover, [{ opacity: 1, easing: 'steps(1, end)' }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], FLIP_TIME, delay);
}

/** An ICM spot displays dealt cards but its hypothetical outcomes have no awarded pot. */
export function DealPreview({ cards, deal }: { cards: (MaybeCard | undefined)[]; deal: string | number }) {
  const rate = useAnimationRate();
  const root = useRef<HTMLSpanElement>(null);
  const first = cards[0];
  const second = cards[1];
  useLayoutEffect(() => {
    if (!rate || !root.current) return;
    const running: Animation[] = [];
    const play: AnimationPlayer = (element, frames, duration, delay = 0) => {
      const animation = element.animate(frames, { duration: duration / rate, delay: delay / rate, fill: 'backwards' });
      running.push(animation);
      return animation;
    };
    root.current.querySelectorAll<HTMLElement>('.table-card').forEach((card, i) => {
      const delay = i * boardDealTime(1);
      play(card, [{ transform: 'translate(-12px, -8px) scale(.75)', opacity: 0 }, { transform: 'none', opacity: 1 }], DEAL_TIME, delay);
      turnCard(card, play, delay + DEAL_TIME);
    });
    return () => running.forEach((animation) => animation.cancel());
  }, [deal, first, second, rate]);
  return <span className="deal-preview" ref={root}>
    <TableCard slot="preview-0" card={first} small /><TableCard slot="preview-1" card={second} small />
  </span>;
}

interface Point { x: number; y: number }
export interface TablePlace { player: Point; bet: Point; dealer: Point }
export function tablePlaces(size: number, heroSeat: number): Record<number, TablePlace> {
  return Object.fromEntries(Array.from({ length: size }, (_, i) => {
    const seat = i + 1;
    const offset = (seat - heroSeat + size) % size;
    const angle = Math.PI / 2 + offset / size * Math.PI * 2;
    const point = (rx: number, ry: number, shift = 0): Point => ({
      x: 50 + rx * Math.cos(angle + shift), y: 50 + ry * Math.sin(angle + shift),
    });
    return [seat, { player: point(44, 40), bet: point(26, 24), dealer: point(36, 30, 0.26) }];
  }));
}

export interface TableMotionScene {
  id: string;
  step: number;
  state: TableState;
  button: number;
  places: Record<number, TablePlace>;
  awards: Record<number, Units> | null;
}

interface SeenScene extends TableMotionScene { cards: Map<string, string>; rate: number }

export function useTableMotion(root: RefObject<HTMLDivElement | null>, scene?: TableMotionScene) {
  const rate = useAnimationRate();
  const seen = useRef<SeenScene | null>(null);
  const running = useRef(new Set<Animation>());
  useLayoutEffect(() => () => {
    running.current.forEach((animation) => animation.cancel());
    running.current.clear();
    seen.current = null;
  }, []);

  useLayoutEffect(() => {
    const table = root.current;
    if (!scene || !table) return;
    const cards = [...table.querySelectorAll<HTMLElement>('[data-card-slot]')];
    const faces = new Map(cards.map((card) => [card.dataset.cardSlot!, card.dataset.cardFace!]));
    const previous = seen.current;
    seen.current = { ...scene, cards: faces, rate };
    const newHand = scene.id !== previous?.id;
    const movedForward = !!previous && scene.step > previous.step;
    const movedBack = !newHand && !!previous && scene.step < previous.step;
    const visibleChanged = faces.size !== previous?.cards.size || [...faces].some(([slot, face]) => previous?.cards.get(slot) !== face);
    if (!newHand && !movedForward && !movedBack && !visibleChanged && previous?.rate === rate) return;

    running.current.forEach((animation) => animation.cancel());
    running.current.clear();
    const layer = table.querySelector('.table-motion-layer');
    layer?.replaceChildren();
    if (!rate || movedBack) return;

    const play: AnimationPlayer = (element, frames, duration, delay = 0) => {
      const animation = element.animate(frames, { duration: duration / rate, delay: delay / rate,
        fill: 'backwards', easing: 'cubic-bezier(.18,.7,.28,1)' });
      running.current.add(animation);
      animation.addEventListener('finish', () => running.current.delete(animation), { once: true });
      return animation;
    };
    const bounds = table.getBoundingClientRect();
    const potBounds = table.querySelector('.pot')?.getBoundingClientRect();
    const pot = potBounds ? { x: 100 * (potBounds.x + potBounds.width / 2 - bounds.x) / bounds.width,
      y: 100 * (potBounds.y + potBounds.height / 2 - bounds.y) / bounds.height } : { x: 50, y: 60 };
    const deck = { x: bounds.x + .46 * bounds.width, y: bounds.y + .34 * bounds.height };
    const seats = scene.state.seats.length;
    const orderedCards = cards.map((card) => {
      const slot = card.dataset.cardSlot!;
      const [row, position] = slot.split('-');
      const board = row === 'board';
      const clockwise = (Number(row) - scene.button - 1 + seats) % seats;
      const order = board ? 2 * seats + Number(position) : Number(position) * seats + clockwise;
      return { card, slot, board, order };
    }).sort((a, b) => a.order - b.order);
    let nextDeal = 0;
    let revealEnd = 0;
    const showdownCards: HTMLElement[] = [];
    for (const { card, slot, board } of orderedCards) {
      const currentFace = faces.get(slot);
      const priorFace = newHand ? undefined : previous?.cards.get(slot);
      if (priorFace === currentFace || (!newHand && !movedForward && priorFace === undefined)) continue;
      const faceUp = currentFace !== 'back' && currentFace !== 'unknown';
      if (priorFace !== undefined) {
        if (faceUp) showdownCards.push(card);
        continue;
      }
      const delay = board ? Math.max(nextDeal, revealEnd) : nextDeal;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--from-x', `${deck.x - box.x - box.width / 2}px`);
      card.style.setProperty('--from-y', `${deck.y - box.y - box.height / 2}px`);
      play(card, flight, DEAL_TIME, delay);
      nextDeal = delay + DEAL_TIME + DEAL_GAP;
      if (faceUp) {
        turnCard(card, play, delay + DEAL_TIME);
        revealEnd = delay + DEAL_TIME + FLIP_TIME;
      }
    }
    for (const card of showdownCards) {
      const delay = Math.max(nextDeal, revealEnd);
      turnCard(card, play, delay);
      revealEnd = delay + FLIP_TIME;
    }

    function pushChips(from: Point, to: Point, kind: string, delay: number) {
      const chips = document.createElement('span');
      chips.className = `chip-stack flying-chips ${kind}`;
      chips.style.left = `${to.x}%`;
      chips.style.top = `${to.y}%`;
      layer?.append(chips);
      play(chips, [
        { transform: `translate(calc(-50% + ${(from.x - to.x) * bounds.width / 100}px), calc(-50% + ${(from.y - to.y) * bounds.height / 100}px)) scale(.8)`, opacity: 0 },
        { opacity: 1, offset: .18 },
        { opacity: 1, offset: .76 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
      ], kind === 'award' ? 255 : 150, delay).addEventListener('finish', () => chips.remove(), { once: true });
    }

    if (newHand || movedForward) {
      let swept = false;
      for (const seat of scene.state.seats) {
        const place = scene.places[seat.seat];
        const before = newHand ? undefined : previous?.state.seats.find((entry) => entry.seat === seat.seat);
        // Per-player antes count in seat.total. A big-blind ante goes in the dead pot.
        if (newHand && seat.ante > 0) pushChips(place.player, pot, 'ante', 75);
        const added = seat.total > (before?.total ?? (scene.state.dead ? 0 : seat.ante));
        if (added) pushChips(place.player, seat.street ? place.bet : pot, newHand ? 'posts' : 'bet', newHand ? 95 : 0);
        if (before && seat.total < before.total) pushChips(place.bet, place.player, 'return', 0);
        if ((scene.awards && seat.street > 0) || (before && seat.street < before.street && previous?.state.phase !== scene.state.phase)) {
          pushChips(place.bet, pot, 'sweep', added ? 90 : 0);
          swept = true;
        }
      }
      if (scene.awards && (newHand || !previous?.awards)) {
        Object.entries(scene.awards).forEach(([seat, amount], i) => {
          if (amount > 0) pushChips(pot, scene.places[Number(seat)].player, 'award', Math.max(nextDeal, revealEnd, swept ? 120 : 35) + i * 18);
        });
      }
    }
  });
}
