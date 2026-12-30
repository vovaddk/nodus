/** When and for how long the sun can shine on a wall: clear sky, nothing in the way. */
import { arcAbove, arcLength, type Arc } from './arcs.ts';
import {
  addDays,
  daysInYear,
  fromDayOfYear,
  standardOffset,
  zoneOffset,
  type CivilDate,
} from './clock.ts';
import { litArcs, type Plane } from './dial.ts';
import { cosd, sind } from './angles.ts';
import { sunDay, type SunDay } from './solar.ts';

export interface Site {
  latitude: number;
  longitude: number;
  zone: string;
}

/** A stretch of the day in minutes on the clock; may begin before 0 or end after 1440. */
export interface Span {
  from: number;
  to: number;
}

export interface LitDay {
  date: CivilDate;
  sun: SunDay;
  /** When the sun is on the wall. */
  spans: Span[];
  hours: number;
  /** When the sun is above a flat horizon. */
  daylight: Span | null;
}

/** Noon by the standard clock of the zone, as UTC. Solar noon is never far from it. */
export function zoneNoon(date: CivilDate, zone: string): number {
  return (
    Date.UTC(date.year, date.month - 1, date.day, 12) - standardOffset(date.year, zone) * 60_000
  );
}

/** Clock minutes at which the sun stands at an hour angle. */
export function clockMinutes(
  hourAngle: number,
  longitude: number,
  equationOfTime: number,
  offset: number,
): number {
  return 720 + 4 * hourAngle - equationOfTime - 4 * longitude + offset;
}

export function litDay(plane: Plane, site: Site, date: CivilDate): LitDay {
  const noon = zoneNoon(date, site.zone);
  const sun = sunDay(noon);
  const offset = zoneOffset(noon, site.zone);
  const toSpan = (arc: Arc): Span => ({
    from: clockMinutes(arc.from, site.longitude, sun.equationOfTime, offset),
    to: clockMinutes(arc.to, site.longitude, sun.equationOfTime, offset),
  });
  const arcs = litArcs(plane, sun.declination);
  const up = arcAbove(
    sind(plane.latitude) * sind(sun.declination),
    cosd(plane.latitude) * cosd(sun.declination),
    0,
  );
  return {
    date,
    sun,
    spans: arcs.map(toSpan),
    hours: arcLength(arcs) / 15,
    daylight: up && toSpan(up),
  };
}

export interface YearOfSun {
  days: LitDay[];
  /** Average hours a day for January to December. */
  months: number[];
  total: number;
  best: number;
  worst: number;
}

export function yearOfSun(plane: Plane, site: Site, year: number): YearOfSun {
  const days = Array.from({ length: daysInYear(year) }, (_, i) =>
    litDay(plane, site, fromDayOfYear(year, i + 1)),
  );
  const sums = new Array<number>(12).fill(0);
  const counts = new Array<number>(12).fill(0);
  for (const d of days) {
    sums[d.date.month - 1]! += d.hours;
    counts[d.date.month - 1]! += 1;
  }
  const months = sums.map((s, i) => s / counts[i]!);
  return {
    days,
    months,
    total: days.reduce((sum, d) => sum + d.hours, 0),
    best: months.indexOf(Math.max(...months)),
    worst: months.indexOf(Math.min(...months)),
  };
}

/** The first day on or after `date` with at least a quarter of an hour of sun on the wall. */
export function nextLitDay(plane: Plane, site: Site, date: CivilDate): LitDay | null {
  for (let i = 0; i <= 366; i++) {
    const day = litDay(plane, site, addDays(date, i));
    if (day.hours >= 0.25) return day;
  }
  return null;
}

export type Verdict = 'good' | 'seasonal' | 'poor';

/** Our own rule of thumb, not a standard: what we would tell the owner of the wall. */
export function verdict(year: YearOfSun): Verdict {
  const mean = year.total / year.days.length;
  const useful = year.months.filter((h) => h >= 1.5).length;
  if (mean < 2 || useful < 6) return 'poor';
  return (year.months[year.worst] ?? 0) < 1.5 ? 'seasonal' : 'good';
}
