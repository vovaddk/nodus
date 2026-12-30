import type { SectionId } from '../core/daytime.ts';

/** The numerals of the dial lead to the parts of the page; this is what a screen reader hears. */
export const NAMES: Record<SectionId, string> = {
  rod: 'how the rod stands',
  turn: 'turn the wall',
  watch: 'why your watch disagrees',
  year: 'the sun through the year',
  take: 'take the drawing',
  night: 'night',
};
