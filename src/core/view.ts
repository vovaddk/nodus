/** Everything the drawings need about one wall at one moment. */
import { analemma, type Analemma } from './analemma.ts';
import { norm360 } from './angles.ts';
import type { Arc } from './arcs.ts';
import {
  addDays,
  fromCivil,
  standardOffset,
  toCivil,
  type CivilDate,
  type CivilTime,
} from './clock.ts';
import type { Config, Place } from './config.ts';
import { solarMinutes } from './correction.ts';
import {
  fitCircle,
  gnomon,
  hourMarks,
  isLit,
  sunVector,
  wallPlane,
  yearArcs,
  type Gnomon,
  type Plane,
  type Wall,
} from './dial.ts';
import { litDay, nextLitDay, type LitDay } from './exposure.ts';
import { sunPosition, type SunPosition } from './solar.ts';
import type { Circle, Vec3 } from './vec.ts';

/** The part that depends on the place and the wall only. */
export interface Face {
  plane: Plane;
  arcs: Arc[];
  frame: Circle;
  plate: Gnomon;
  /** Shift of the hour marks in degrees; 0 on a dial that shows solar time. */
  shift: number;
  /** Only on a dial that shows clock time. */
  eight: Analemma | null;
}

export function face(place: Place, wall: Wall, hours: Config['hours'], year: number): Face {
  const plane = wallPlane(place.latitude, wall);
  const arcs = yearArcs(plane);
  const clock = hours === 'clock';
  const shift = clock ? place.longitude - standardOffset(year, place.zone) / 4 : 0;
  return {
    plane,
    arcs,
    frame: fitCircle(plane),
    plate: gnomon(plane),
    shift,
    eight: clock ? analemma(plane, place, year, hourMarks(arcs, shift)) : null,
  };
}

export interface View extends Face {
  place: Place;
  wall: Wall;
  utc: number;
  civil: CivilTime;
  sun: SunPosition;
  sunVec: Vec3;
  lit: boolean;
  /** What the shadow says, in minutes after midnight. */
  reading: number;
  day: LitDay;
}

export function view(f: Face, place: Place, utc: number, hours: Config['hours']): View {
  const civil = toCivil(utc, place.zone);
  const sun = sunPosition(utc, place.latitude, place.longitude);
  const sunVec = sunVector(f.plane, sun.declination, sun.hourAngle);
  const day = litDay(f.plane, place, civil);
  const solar = solarMinutes(utc, place.longitude);
  const reading =
    hours === 'clock'
      ? solar + standardOffset(civil.year, place.zone) - 4 * place.longitude
      : solar;
  return {
    ...f,
    place,
    wall: f.plane.wall,
    utc,
    civil,
    sun,
    sunVec,
    lit: isLit(f.plane, sunVec),
    reading: ((reading % 1440) + 1440) % 1440,
    day,
  };
}

export interface NextShadow {
  /** When the sun first touches the wall. */
  first: number;
  /** A little later, when the shadow is easy to read. */
  clear: number;
}

/** Null while there is a shadow. Every wall has the sun on some days, whichever way it looks. */
export function nextShadow(f: Face, place: Place, now: number): NextShadow | null {
  const s = sunPosition(now, place.latitude, place.longitude);
  if (isLit(f.plane, sunVector(f.plane, s.declination, s.hourAngle))) return null;
  let date: CivilDate = toCivil(now, place.zone);
  // Near the equinox a wall can have the sun twice a day, for a few minutes each time.
  for (let i = 0; i < 30; i++) {
    const day = nextLitDay(f.plane, place, date);
    if (!day) return null;
    for (const { from, to } of day.spans) {
      const at = (minutes: number) =>
        fromCivil({ ...day.date, minutes: Math.ceil(minutes) }, place.zone);
      // A moment inside a span is lit, so a span that began before now is over.
      if (to - from >= 15 && at(from) > now)
        return { first: at(from), clear: at(from + Math.min(75, (to - from) * 0.3)) };
    }
    date = addDays(day.date, 1);
  }
  return null;
}

const POINTS = [
  'north',
  'north-northeast',
  'northeast',
  'east-northeast',
  'east',
  'east-southeast',
  'southeast',
  'south-southeast',
  'south',
  'south-southwest',
  'southwest',
  'west-southwest',
  'west',
  'west-northwest',
  'northwest',
  'north-northwest',
] as const;

export const compassPoint = (azimuth: number) => POINTS[Math.round(norm360(azimuth) / 22.5) % 16]!;

export function formatCoordinates(p: Pick<Place, 'latitude' | 'longitude'>): string {
  const part = (x: number, plus: string, minus: string) =>
    `${Math.abs(x).toFixed(2)}° ${x < 0 ? minus : plus}`;
  return `${part(p.latitude, 'N', 'S')}, ${part(p.longitude, 'E', 'W')}`;
}
