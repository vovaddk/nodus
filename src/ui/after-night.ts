import { fromCivil } from '../core/clock.ts';
import { scrollMinutes, SECTIONS } from '../core/daytime.ts';
import { nextShadow, type NextShadow, type View } from '../core/view.ts';

/** The first shadow after the night at the foot of the page. */
export function shadowAfterNight(v: View): NextShadow | null {
  const { year, month, day, minutes } = v.civil;
  const foot = scrollMinutes(v.day.daylight, minutes, { section: SECTIONS.length - 1, read: 0.5 });
  return nextShadow(
    v,
    v.place,
    fromCivil({ year, month, day, minutes: Math.round(foot) }, v.place.zone),
  );
}
