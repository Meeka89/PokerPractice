import { readFileSync } from 'node:fs';
import { classCombos, type HandClass } from '../src/engine/range.ts';

export function loadPreflopCallEquity(source: string) {
  const { data } = JSON.parse(readFileSync(source, 'utf8')) as {
    data: { classes: string[]; matrix: [number, number, number][][] };
  };
  const classes = data.classes.map((c) => (c.slice(0, 2).toUpperCase() + c.slice(2)) as HandClass);
  const combos = classes.map(classCombos);
  if (new Set(classes).size !== 169 || combos.some((c) => !c.length)) throw new Error('Expected all 169 hand classes');

  // Suit symmetry lets one representative hand stand in for each caller class.
  const compatible = combos.map(([[a, b]]) => combos.map((group) =>
    group.filter(([c, d]) => a !== c && a !== d && b !== c && b !== d).length));
  const equity = data.matrix.map((row) => row.map(([win, tie]) => win + tie / 2));

  return (shove: ReadonlyMap<HandClass, number>, price: number, finalPot: number): string => {
    const weights = classes.map((hand) => shove.get(hand) ?? 0);
    return classes.filter((_, hero) => {
      let total = 0;
      let won = 0;
      for (let villain = 0; villain < classes.length; villain++) {
        const weight = compatible[hero][villain] * weights[villain];
        total += weight;
        won += equity[hero][villain] * weight;
      }
      return total > 0 && won * finalPot >= total * price;
    }).join(', ');
  };
}
