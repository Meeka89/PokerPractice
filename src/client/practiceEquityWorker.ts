import { countRunouts, type RunoutInput } from '../engine/allInEquity.ts';

self.onmessage = ({ data }: MessageEvent<{ key: string; cards: RunoutInput }>) => {
  self.postMessage({ key: data.key, counts: countRunouts(data.cards) });
};
