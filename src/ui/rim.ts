/** How far from the edge of the window its numerals and ticks stand. */
import type { Rim } from '../core/window.ts';

export interface RimStyle extends Rim {
  /** Size of the numerals. */
  figure: number;
}

/** On a small screen the numerals step back into the margin when the writing begins. */
export function rimFor(width: number, height: number, reading: boolean): RimStyle {
  if (reading && width < 760) return { numeral: 13, outer: 24, inner: 29, gap: 22, figure: 13 };
  const numeral = Math.min(62, Math.max(23, Math.min(width, height * 1.6) * 0.036));
  return {
    numeral,
    outer: numeral * 1.85,
    inner: numeral * 3.2,
    gap: numeral * 1.55,
    figure: numeral * 0.94,
  };
}
