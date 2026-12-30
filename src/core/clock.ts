/** Civil time in an IANA zone, through Intl only. */

export interface CivilDate {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}

export interface CivilTime extends CivilDate {
  /** Minutes after midnight on the clock, 0 to 1439. */
  minutes: number;
}

const MINUTE = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(zone, f);
  }
  return f;
}

export function isZone(zone: string): boolean {
  try {
    formatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** Minutes the clock in `zone` is ahead of UTC at a moment. */
export function zoneOffset(utcMs: number, zone: string): number {
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const { type, value } of formatter(zone).formatToParts(utcMs)) part[type] = Number(value);
  const local = Date.UTC(
    part.year ?? 1970,
    (part.month ?? 1) - 1,
    part.day ?? 1,
    part.hour ?? 0,
    part.minute ?? 0,
    part.second ?? 0,
  );
  return Math.round((local - Math.floor(utcMs / 1000) * 1000) / MINUTE);
}

export function toCivil(utcMs: number, zone: string): CivilTime {
  const d = new Date(utcMs + zoneOffset(utcMs, zone) * MINUTE);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

/**
 * The moment when the clock in `zone` shows this time. A time that a spring change skips moves
 * forward by the size of the change; a time that comes twice in autumn is taken the first time.
 */
export function fromCivil(c: CivilTime, zone: string): number {
  const wall = Date.UTC(c.year, c.month - 1, c.day, 0, c.minutes);
  const before = zoneOffset(wall - 86_400_000, zone);
  const after = zoneOffset(wall + 86_400_000, zone);
  for (const offset of [before, after]) {
    const ms = wall - offset * MINUTE;
    if (zoneOffset(ms, zone) === offset) return ms;
  }
  return wall - before * MINUTE;
}

/** The offset without summer time: the smaller one of January and July. */
export function standardOffset(year: number, zone: string): number {
  return Math.min(
    zoneOffset(Date.UTC(year, 0, 1, 12), zone),
    zoneOffset(Date.UTC(year, 6, 1, 12), zone),
  );
}

const isLeap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
export const daysInYear = (year: number) => (isLeap(year) ? 366 : 365);

export function dayOfYear(c: CivilDate): number {
  return (Date.UTC(c.year, c.month - 1, c.day) - Date.UTC(c.year, 0, 1)) / 86_400_000 + 1;
}

export function fromDayOfYear(year: number, day: number): CivilDate {
  const d = new Date(Date.UTC(year, 0, day));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function addDays(c: CivilDate, days: number): CivilDate {
  const d = new Date(Date.UTC(c.year, c.month - 1, c.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const formatDate = (c: CivilDate) => `${c.day} ${MONTHS[c.month - 1] ?? ''}`;

const two = (n: number) => String(n).padStart(2, '0');

/** "09:05" from minutes after midnight; wraps round the day. */
export function formatMinutes(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
}

export const isoDate = (c: CivilDate) =>
  `${String(c.year).padStart(4, '0')}-${two(c.month)}-${two(c.day)}`;

export function parseIsoDate(text: string): CivilDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const c = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const d = new Date(Date.UTC(c.year, c.month - 1, c.day));
  const real = d.getUTCMonth() === c.month - 1 && d.getUTCDate() === c.day;
  // The low accuracy formulas are meant for our time, not for the Middle Ages.
  return real && c.year >= 1950 && c.year <= 2099 ? c : null;
}

export function parseTime(text: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(text);
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[1]) < 24 && Number(m[2]) < 60 ? minutes : null;
}
