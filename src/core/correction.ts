/** Why a watch and a sundial disagree, as three parts that add up exactly. */
import { standardOffset, zoneOffset, toCivil } from './clock.ts';
import type { Site } from './exposure.ts';
import { sunDay } from './solar.ts';

export interface Correction {
  /** Minutes to add to the sundial, each part signed. */
  longitude: number;
  equation: number;
  summer: number;
  total: number;
  /** The middle of the time zone in degrees east. */
  meridian: number;
}

export function correction(utcMs: number, site: Site): Correction {
  const year = toCivil(utcMs, site.zone).year;
  const standard = standardOffset(year, site.zone);
  const longitude = standard - 4 * site.longitude;
  const equation = -sunDay(utcMs).equationOfTime;
  const summer = zoneOffset(utcMs, site.zone) - standard;
  return {
    longitude,
    equation,
    summer,
    total: longitude + equation + summer,
    meridian: standard / 4,
  };
}

/** Apparent solar time in minutes after midnight, 0 to 1440. */
export function solarMinutes(utcMs: number, longitude: number): number {
  const minutes = utcMs / 60_000 + sunDay(utcMs).equationOfTime + 4 * longitude;
  return ((minutes % 1440) + 1440) % 1440;
}

/** Whole seconds, rounded so that the shown parts add up to the shown total. */
export function roundedParts(c: Correction) {
  const longitude = Math.round(c.longitude * 60);
  const equation = Math.round(c.equation * 60);
  const summer = Math.round(c.summer * 60);
  return { longitude, equation, summer, total: longitude + equation + summer };
}

/** "+9 min 08 s"; uses a real minus sign. */
export function formatSeconds(seconds: number, sign = true): string {
  const s = Math.abs(Math.round(seconds));
  const mark = seconds < 0 ? '\u2212' : sign && s > 0 ? '+' : '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  const text = h
    ? m === 0 && rest === 0
      ? `${h} h`
      : `${h} h ${String(m).padStart(2, '0')} min${rest ? ` ${String(rest).padStart(2, '0')} s` : ''}`
    : rest
      ? `${m} min ${String(rest).padStart(2, '0')} s`
      : `${m} min`;
  return mark + text;
}
