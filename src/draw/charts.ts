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
import type { LitDay, Span, YearOfSun } from '../core/exposure.ts';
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

/** The moment of the page in the picture, both as shares of its width and height. */
function placeOfMoment(v: View): { x: number; y: number } {
  const minutes = (v.civil.minutes - summer(v.civil, v.place.zone) + 1440) % 1440;
  return { x: (dayOfYear(v.civil) - 0.5) / daysInYear(v.civil.year), y: minutes / 1440 };
}

export function carpetMark(v: View, live: boolean): string {
  const { x, y } = placeOfMoment(v);
  // The word stands on the side with more room, in January clear of the hours at the edge.
  const side = x > 0.5 ? `right:${n((1 - x) * 100)}%` : `left:max(${n(x * 100)}%, 3rem)`;
  const word = live ? 'now' : 'chosen moment';
  return `<span class="now-line" style="left:${n(x * 100)}%"></span>${dot(x, y)}<span class="now-word" style="${side};top:${n(y * 100)}%">${word}</span>`;
}

const cut = (a: readonly Span[], b: readonly Span[]): Span[] =>
  a
    .flatMap((p) => b.map((q) => ({ from: Math.max(p.from, q.from), to: Math.min(p.to, q.to) })))
    .filter((s) => s.to > s.from);

/** What is left of the day, midnight to midnight, without these stretches of it. */
function rest(spans: readonly Span[]): Span[] {
  let left: Span[] = [{ from: 0, to: 1440 }];
  for (const s of spans)
    left = cut(left, [
      { from: 0, to: s.from },
      { from: s.to, to: 1440 },
    ]);
  return left;
}

export type Area = 'lit' | 'shade' | 'night';

/** The minutes of a day of the picture that belong to an area. */
export function areaOf(day: LitDay, area: Area, zone: string): Span[] {
  const late = summer(day.date, zone);
  const turned = (spans: readonly Span[]) =>
    cut(
      spans.flatMap(({ from, to }) =>
        [-1440, 0, 1440].map((t) => ({ from: from + t - late, to: to + t - late })),
      ),
      [{ from: 0, to: 1440 }],
    );
  if (area === 'lit') return turned(day.spans);
  const light = day.daylight ? turned([day.daylight]) : [];
  return area === 'night' ? rest(light) : cut(light, rest(turned(day.spans)));
}

/** `half` is half the length of the words in days, `least` the height in minutes that they need. */
const NAMES: { area: Area; words: string; half: number; least: number }[] = [
  { area: 'lit', words: 'sun on this wall', half: 62, least: 120 },
  { area: 'shade', words: 'daylight, sun behind the wall', half: 40, least: 85 },
  { area: 'night', words: 'night', half: 30, least: 120 },
];

export interface AreaName {
  area: Area;
  words: string;
  /** Day of the year, from 0, and minute of the day in the middle of the words. */
  day: number;
  minute: number;
}

/** Where the picture is high enough for the name of each area; an area without room stays unnamed. */
export function areaNames(year: YearOfSun, v: View): AreaName[] {
  const { days } = year;
  const mark = placeOfMoment(v);
  return NAMES.flatMap(({ area, words, half, least }) => {
    const spans = days.map((d, i) => (i % 5 ? [] : areaOf(d, area, v.place.zone)));
    let best: AreaName | null = null;
    let score = -500;
    // Left of the middle, away from the hours at the edge and from the shadow of the page.
    for (let day = 100; day <= 265; day += 5) {
      let common: Span[] = [{ from: 0, to: 1440 }];
      for (let i = day - half + (half % 5); i <= day + half; i += 5)
        common = cut(common, spans[i]!);
      for (const { from, to } of common) {
        if (to - from < least) continue;
        // In the middle of the area, or a little higher or lower to make room for the mark.
        for (const share of [0.5, 0.3, 0.7]) {
          const minute = from + (to - from) * share;
          if (Math.min(minute - from, to - minute) < least / 2) continue;
          const beside = Math.abs(mark.y * 1440 - minute) < 100;
          const crossed = Math.abs(mark.x * days.length - day) < half;
          const worth =
            to -
            from -
            Math.abs(day - 150) * 1.2 -
            Math.abs(share - 0.5) * 100 -
            (beside ? 1000 : 0) -
            (crossed ? 60 : 0);
          if (worth <= score) continue;
          score = worth;
          best = { area, words, day, minute };
        }
      }
    }
    return best ? [best] : [];
  });
}

export const carpetNames = (year: YearOfSun, v: View): string =>
  areaNames(year, v)
    .map(
      ({ area, words, day, minute }) =>
        `<span class="in-${area}" style="left:${n(((day + 0.5) / year.days.length) * 100)}%;top:${n((minute / 1440) * 100)}%">${words}</span>`,
    )
    .join('');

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
