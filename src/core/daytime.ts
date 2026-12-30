/**
 * The day that passes while the page is scrolled. It begins with the moment in the first window.
 * By day the shadow swings back to the morning; after sunset time runs on through the night to it.
 * The page ends in the dark.
 */
import type { LitDay } from './exposure.ts';

export const SECTIONS = ['rod', 'turn', 'watch', 'year', 'take', 'night'] as const;
export type SectionId = (typeof SECTIONS)[number];

/** When each section begins, as a share of the daylight; the last value is the foot of the page.
 * The part about the watch holds noon, because its sum begins with the shadow on 12. */
const BEGINS = [0.14, 0.31, 0.48, 0.66, 0.82, 1.03, 1.3];
/** The first part of the way down moves nothing, so that the shadow can be dragged in peace. */
const REST = 0.15;

/** Section -1 is the way from the first window to the first section. */
export interface Reading {
  section: number;
  /** 0 to 1 inside the section. */
  read: number;
}

function times(daylight: LitDay['daylight'], start: number) {
  // Without a sunrise an ordinary day has to do; the sun then stays where it really is.
  const { from, to } =
    daylight && daylight.to - daylight.from < 1380 && daylight.to - daylight.from > 60
      ? daylight
      : { from: 360, to: 1080 };
  const at = (i: number) => from + (to - from) * (BEGINS[i] ?? 0);
  const night = start <= to ? 0 : 1440;
  return [start, ...BEGINS.map((_, i) => at(i) + night)];
}

/** Clock minutes for a place on the page. After midnight they run on past 1440, and past 2880. */
export function scrollMinutes(
  daylight: LitDay['daylight'],
  start: number,
  { section, read }: Reading,
): number {
  const all = times(daylight, start);
  const [a, b] = [all[section + 1]!, all[section + 2]!];
  const share = Math.min(1, Math.max(0, section < 0 ? (read - REST) / (1 - REST) : read));
  return a + (b - a) * share;
}

/** The place on the page where the clock shows this time of the day; at the ends the nearest one. */
export function readingAt(daylight: LitDay['daylight'], start: number, minutes: number): Reading {
  const all = times(daylight, start);
  // Hours that the page leaves out belong to the nearer end of it.
  const early = all[1]! - (1440 - (all.at(-1)! - all[1]!)) / 2;
  const m = early + ((((minutes - early) % 1440) + 1440) % 1440);
  for (let i = 0; i < SECTIONS.length; i++) {
    const [a, b] = [all[i + 1]!, all[i + 2]!];
    if (m < b) return { section: i, read: Math.max(0, (m - a) / (b - a)) };
  }
  return { section: SECTIONS.length - 1, read: 1 };
}
