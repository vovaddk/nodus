import {
  dayOfYear,
  daysInYear,
  formatDate,
  fromDayOfYear,
  MONTHS,
  standardOffset,
  zoneOffset,
  type CivilDate,
} from '../core/clock.ts';
import type { Place } from '../core/config.ts';
import type { Span, YearOfSun } from '../core/exposure.ts';
import { zoneNoon } from '../core/exposure.ts';
import { sunDay } from '../core/solar.ts';
import type { View } from '../core/view.ts';
import { line, n, path } from './svg.ts';

export interface EquationYear {
  /** Minutes the dial is ahead of an even clock, for every day. */
  days: number[];
  fast: { day: number; minutes: number };
  slow: { day: number; minutes: number };
}

export function equationYear(year: number, zone: string): EquationYear {
  const days = Array.from(
    { length: daysInYear(year) },
    (_, i) => sunDay(zoneNoon(fromDayOfYear(year, i + 1), zone)).equationOfTime,
  );
  const max = Math.max(...days);
  const min = Math.min(...days);
  return {
    days,
    fast: { day: days.indexOf(max) + 1, minutes: max },
    slow: { day: days.indexOf(min) + 1, minutes: min },
  };
}

/** Chart space: 1000 units for the year, 10 units for a minute, zero in the middle. */
const EQ = { w: 1000, h: 350, zero: 175, k: 10 };
const dayX = (day: number, count: number) => ((day - 0.5) / count) * EQ.w;

export function equationArt(e: EquationYear): string {
  const count = e.days.length;
  const points = e.days.map((m, i): [number, number] => [dayX(i + 1, count), EQ.zero - m * EQ.k]);
  return (
    path(
      'q-zero',
      line([
        [0, EQ.zero],
        [EQ.w, EQ.zero],
      ]),
    ) + path('q-curve', line(points))
  );
}

const dot = (x: number, y: number) =>
  `<span class="dot" style="left:${n(x * 100)}%;top:${n(y * 100)}%"></span>`;

/** Marks for the chosen day. HTML, because the charts are stretched and a circle would be too. */
export function equationMark(e: EquationYear, v: View): string {
  const day = dayOfYear(v.civil);
  return dot(dayX(day, e.days.length) / EQ.w, (EQ.zero - e.days[day - 1]! * EQ.k) / EQ.h);
}

/** What summer time adds on a day. The picture leaves it out, or it would have a step twice a year. */
const summer = (date: CivilDate, zone: string) =>
  zoneOffset(zoneNoon(date, zone), zone) - standardOffset(date.year, zone);

export function carpetMark(v: View): string {
  const minutes = (v.civil.minutes - summer(v.civil, v.place.zone) + 1440) % 1440;
  const x = (dayOfYear(v.civil) - 0.5) / daysInYear(v.civil.year);
  return `<span class="now-line" style="left:${n(x * 100)}%"></span>${dot(x, minutes / 1440)}`;
}

/** Sun on the wall: a column for every day, midnight at the top and at the foot. */
const CARPET = { w: 1095, h: 480 };

export function carpetArt(year: YearOfSun, zone: string): string {
  const w = CARPET.w / year.days.length;
  const k = CARPET.h / 1440;
  const column = (i: number, { from, to }: Span, late: number) => {
    let d = '';
    for (const turn of [-1440, 0, 1440]) {
      const a = Math.max(0, from + turn - late);
      const b = Math.min(1440, to + turn - late);
      if (b > a) d += `M${n(i * w)} ${n(a * k)}h${n(w + 0.3)}V${n(b * k)}h${n(-w - 0.3)}Z`;
    }
    return d;
  };
  let day = '';
  let lit = '';
  year.days.forEach((d, i) => {
    const late = summer(d.date, zone);
    if (d.daylight) day += column(i, d.daylight, late);
    for (const s of d.spans) lit += column(i, s, late);
  });
  return `<rect class="s-night" width="${CARPET.w}" height="${CARPET.h}"/>${path('s-day', day)}${path('s-lit', lit)}`;
}

const minutes = (m: number) => {
  const s = Math.round(Math.abs(m) * 60);
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
};

export const extremes = (e: EquationYear, year: number) =>
  `The dial runs furthest ahead on ${formatDate(fromDayOfYear(year, e.fast.day))}, by ${minutes(e.fast.minutes)}, and furthest behind on ${formatDate(fromDayOfYear(year, e.slow.day))}, by ${minutes(e.slow.minutes)}.`;

export function equationRows(year: number, place: Place): string {
  return MONTHS.map((name, i) => {
    const cells = [1, 11, 21].map((day) => {
      const m = sunDay(zoneNoon({ year, month: i + 1, day }, place.zone)).equationOfTime;
      return `<td>${m < 0 ? '−' : '+'}${minutes(m)}</td>`;
    });
    return `<tr><th scope="row">${name}</th>${cells.join('')}</tr>`;
  }).join('');
}
