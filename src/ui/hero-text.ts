/** The few words of the first window. */
import {
  addDays,
  formatDate,
  formatMinutes,
  isoDate,
  toCivil,
  type CivilDate,
} from '../core/clock.ts';
import type { NextShadow, View } from '../core/view.ts';

/** "today", "tomorrow" or "on 3 February". */
export function dayWord(date: CivilDate, from: CivilDate): string {
  if (isoDate(date) === isoDate(from)) return 'today';
  return isoDate(date) === isoDate(addDays(from, 1)) ? 'tomorrow' : `on ${formatDate(date)}`;
}

export interface HeroState {
  view: View;
  live: boolean;
  next: NextShadow | null;
}

export function whenText({ view: v, live }: HeroState): string {
  const time = formatMinutes(v.civil.minutes);
  return live ? `It is ${time} in` : `${time} on ${formatDate(v.civil)} in`;
}

/** Empty while there is a shadow. */
export function nextText({ view: v, next }: HeroState): string {
  if (v.lit || !next) return '';
  const why = v.sun.altitude < 0 ? 'The sun is down.' : 'The sun is behind this wall.';
  const c = toCivil(next.first, v.place.zone);
  return `${why} The next shadow falls ${dayWord(c, v.civil)} at\u00a0${formatMinutes(c.minutes)}.`;
}

export const sunTime = (minutes: number) => `${formatMinutes(minutes)} by the sun`;
