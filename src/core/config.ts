/** What the visitor has chosen, and its form in the address bar. */
import { clamp, norm360 } from './angles.ts';
import {
  formatMinutes,
  isoDate,
  isZone,
  parseIsoDate,
  parseTime,
  type CivilDate,
} from './clock.ts';
import { sunnySide } from './window.ts';
import { MAX_LATITUDE, MAX_LEAN, type Wall } from './dial.ts';
import { nearestTown, townById, type Town } from './towns.ts';

export interface Place {
  /** Null for coordinates that the visitor typed or measured. */
  id: string | null;
  name: string;
  latitude: number;
  longitude: number;
  zone: string;
}

export type Hours = 'solar' | 'clock';
export const FINISHES = ['painted', 'slate', 'metal'] as const;
export type Finish = (typeof FINISHES)[number];

/** Side of the square plate in millimetres. */
export const SIZE = { min: 300, max: 2400, step: 50, start: 900 } as const;
export const MOTTO_LENGTH = 40;

export interface Config {
  place: Place;
  wall: Wall;
  /** A chosen moment on the clock of the place, or null to follow the present. */
  moment: { date: CivilDate; minutes: number } | null;
  hours: Hours;
  finish: Finish;
  size: number;
  motto: string;
}

export const placeOf = ({ id, name, latitude, longitude, zone }: Town): Place => ({
  id,
  name,
  latitude,
  longitude,
  zone,
});

export const ownPlace = (latitude: number, longitude: number, zone?: string): Place => ({
  id: null,
  name: 'Your own place',
  latitude: Math.round(clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * 1000) / 1000,
  longitude: Math.round(clamp(longitude, -180, 180) * 1000) / 1000,
  zone: zone && isZone(zone) ? zone : nearestTown(latitude, longitude).zone,
});

export const DEFAULTS: Config = {
  place: placeOf(townById('whitby')!),
  wall: { azimuth: 180, lean: 0 },
  moment: null,
  hours: 'solar',
  finish: 'painted',
  size: SIZE.start,
  motto: '',
};

const number = (text: string | null, min: number, max: number): number | null => {
  if (text === null || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
};

/** Anything missing or wrong falls back to the default, one value at a time. */
export function parseConfig(search: string, home: Place = DEFAULTS.place): Config {
  const q = new URLSearchParams(search);
  const latitude = number(q.get('lat'), -MAX_LATITUDE, MAX_LATITUDE);
  const longitude = number(q.get('lon'), -180, 180);
  const town = townById(q.get('at') ?? '');
  const place = town
    ? placeOf(town)
    : latitude !== null && longitude !== null
      ? ownPlace(latitude, longitude, q.get('zone') ?? undefined)
      : home;

  const date = parseIsoDate(q.get('day') ?? '');
  const minutes = parseTime(q.get('time') ?? '');
  const size = number(q.get('size'), SIZE.min, SIZE.max);
  const finish = q.get('finish');
  return {
    place,
    wall: {
      azimuth: norm360(Math.round(number(q.get('wall'), 0, 360) ?? sunnySide(place.latitude))),
      lean: Math.round(number(q.get('lean'), -MAX_LEAN, MAX_LEAN) ?? 0),
    },
    moment: date && minutes !== null ? { date, minutes } : null,
    hours: q.get('hours') === 'clock' ? 'clock' : 'solar',
    finish: FINISHES.find((f) => f === finish) ?? DEFAULTS.finish,
    size: size === null ? SIZE.start : Math.round(size / SIZE.step) * SIZE.step,
    motto: cleanMotto(q.get('motto') ?? '').trim(),
  };
}

/** One line without control characters. */
export const cleanMotto = (text: string) =>
  Array.from(text.replace(/[\p{C}\s]+/gu, ' '))
    .slice(0, MOTTO_LENGTH)
    .join('');

export function configSearch(c: Config): string {
  const q = new URLSearchParams();
  if (c.place.id) q.set('at', c.place.id);
  else {
    q.set('lat', String(c.place.latitude));
    q.set('lon', String(c.place.longitude));
    q.set('zone', c.place.zone);
  }
  q.set('wall', String(c.wall.azimuth));
  if (c.wall.lean) q.set('lean', String(c.wall.lean));
  if (c.moment) {
    q.set('day', isoDate(c.moment.date));
    q.set('time', formatMinutes(c.moment.minutes));
  }
  if (c.hours !== DEFAULTS.hours) q.set('hours', c.hours);
  if (c.finish !== DEFAULTS.finish) q.set('finish', c.finish);
  if (c.size !== DEFAULTS.size) q.set('size', String(c.size));
  if (c.motto.trim()) q.set('motto', c.motto.trim());
  return `?${q.toString().replaceAll('%3A', ':').replaceAll('%2F', '/')}`;
}
