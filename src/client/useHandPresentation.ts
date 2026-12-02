import { useEffect, useLayoutEffect, useState } from 'react';
import type { Frame } from '../engine/replay.ts';
import { boardDealTime, holeDealTime, useAnimationRate } from './components/TableMotion.tsx';

interface Cursor {
  id: string;
  step: number;
  target: number;
}

/** Play the engine's available frames while leaving game actions and persistence to the caller. */
export function useHandPresentation(id: string | undefined, frames: Frame[] | undefined, firstStep = 0) {
  const rate = useAnimationRate();
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const target = (frames?.length ?? 0) - 1;
  const previous = cursor?.id === id ? cursor : null;
  // After the hero acts, show that action immediately and pace the responses from there.
  const next = previous && previous.step === previous.target && target > previous.target;
  const step = rate ? Math.min(target, previous ? previous.step + Number(next) : firstStep) : target;
  const frame = frames?.[step];
  const caughtUp = step === target;

  useLayoutEffect(() => {
    if (!id || step < 0 || (previous?.step === step && previous.target === target)) return;
    setCursor({ id, step, target });
  }, [id, step, target, previous]);

  const newBoard = (frame?.boardVisible ?? 0) - (frames?.[step - 1]?.boardVisible ?? 0);
  const wait = step === 0 && frame ? holeDealTime(frame.state.seats.length) : newBoard > 0 ? boardDealTime(newBoard) : 180;
  useEffect(() => {
    if (!id || !rate || caughtUp) return;
    const timer = window.setTimeout(() => setCursor({ id, step: step + 1, target }), wait / rate);
    return () => window.clearTimeout(timer);
  }, [id, rate, caughtUp, step, target, wait]);

  return { frame, step, caughtUp };
}
