/** The figure of eight that corrects a clock-time dial for the uneven sun, on one hour line. */
import { daysInYear, fromDayOfYear, standardOffset } from './clock.ts';
import { facing, GRAZING, isLit, shadowOf, sunVector, type HourMark, type Plane } from './dial.ts';
import type { Site } from './exposure.ts';
import { sunPosition } from './solar.ts';
import type { Vec2 } from './vec.ts';

export interface Analemma {
  /** The full hour on the clock, without summer time, at which the shadow of the ball is on it. */
  hour: number;
  /** Pieces of the curve; more than one if the wall loses the sun at that hour in some season. */
  lines: Vec2[][];
}

const STEP = 5;

/** On the hour line nearest to noon, where dials traditionally carry it. */
export function analemma(
  plane: Plane,
  site: Site,
  year: number,
  marks: readonly HourMark[],
): Analemma | null {
  const mark = [...marks].sort((a, b) => Math.abs(a.hour - 12) - Math.abs(b.hour - 12))[0];
  if (!mark) return null;
  const { hour } = mark;
  const offset = standardOffset(year, site.zone);
  const lines: Vec2[][] = [];
  let open = false;
  // One step beyond the end of the year closes the curve.
  for (let day = 1; day <= daysInYear(year) + STEP; day += STEP) {
    const { month, day: date } = fromDayOfYear(year, ((day - 1) % daysInYear(year)) + 1);
    const { declination, hourAngle } = sunPosition(
      Date.UTC(year, month - 1, date, hour) - offset * 60_000,
      site.latitude,
      site.longitude,
    );
    const sun = sunVector(plane, declination, hourAngle);
    if (!isLit(plane, sun) || facing(plane, sun) < GRAZING) {
      open = false;
      continue;
    }
    if (!open) lines.push([]);
    open = true;
    lines[lines.length - 1]!.push(shadowOf(plane, sun));
  }
  const drawn = lines.filter((l) => l.length > 1);
  return drawn.length ? { hour, lines: drawn } : null;
}
