/** Every changing word and drawing below the first window, as pure functions of the state. */
import { worstMisreading } from '../core/advice.ts';
import {
  dayOfYear,
  daysInYear,
  formatDate,
  formatMinutes,
  MONTHS,
  toCivil,
} from '../core/clock.ts';
import type { Config } from '../core/config.ts';
import { correction, formatSeconds, roundedParts } from '../core/correction.ts';
import { litDay, verdict, yearOfSun, type Verdict, type YearOfSun } from '../core/exposure.ts';
import { sunPosition, OBLIQUITY } from '../core/solar.ts';
import { compassPoint, face, formatCoordinates, type View } from '../core/view.ts';
import {
  carpetArt,
  carpetMark,
  carpetNames,
  equationArt,
  equationMark,
  equationRows,
  equationYear,
  extremes,
  type EquationYear,
} from '../draw/charts.ts';
import { gnomonShape, hourPieces, platePreview } from '../draw/sheet.ts';
import { skyArt, skyNames, skyPoints } from '../draw/sky.ts';
import { missingLetters } from '../draw/outline.ts';
import { sideArt } from '../draw/side.ts';
import { escapeXml } from '../draw/svg.ts';
import { shadowAfterNight } from './after-night.ts';

type Outputs = Record<string, string>;

const name = (v: View) => (v.place.id ? escapeXml(v.place.name) : 'your place');

function rod(v: View): Outputs {
  const { latitude } = v.place;
  const angle = Math.abs(latitude).toFixed(2);
  const sky =
    latitude >= 0
      ? 'Follow it backwards through the wall and you come to the North Star.'
      : 'Follow it backwards through the wall and you come to the south pole of the sky, a dark place near the Southern Cross.';
  return {
    side: sideArt(latitude),
    'rod-angle': `${angle}°`,
    'rod-text': `Seen from the side it slopes at ${angle}°, the latitude of ${name(v)}. ${sky} The sky turns round this line, so at the same hour the shadow lies in the same place in June and in December.`,
    'rod-place': v.place.id
      ? formatCoordinates(v.place)
      : `Measured: ${formatCoordinates(v.place)}`,
  };
}

const minutesOf = (hourAngle: number) => formatMinutes(Math.min(1440, 720 + hourAngle * 4));

function turn(v: View): Outputs {
  const { azimuth, lean } = v.wall;
  const spans = v.arcs.map((r) => `from ${minutesOf(r.from)} to ${minutesOf(r.to)}`);
  const hours = v.arcs.some((r) => r.to - r.from >= 360)
    ? 'In summer the sun goes all the way round and can touch this wall at any hour.'
    : `Over the year it can get the sun ${spans.join(' and ')}, sun time.`;
  const noon = Math.round(720 + correction(v.utc, v.place).total);
  const side = v.sun.declination < v.place.latitude ? 'south' : 'north';
  const wrong = Math.max(...[-OBLIQUITY, 0, OBLIQUITY].map((d) => worstMisreading(v.plane, d, 5)));
  return {
    word: compassPoint(azimuth),
    sky: skyArt(v),
    'sky-names': skyNames(v),
    'sky-points': skyPoints(v.place.latitude),
    'wall-out': `${azimuth}°`,
    'lean-out': lean === 0 ? 'upright' : `${Math.abs(lean)}° ${lean > 0 ? 'back' : 'forward'}`,
    'turn-hours': hours,
    'turn-measure': `To find the direction without a compass, hang a weight on a string. At ${formatMinutes(noon)} on ${formatDate(v.civil)} the sun stands due ${side} of ${name(v)}, and the shadow of the string lies exactly north and south. Measure with care: a wall that is 5° out makes the dial wrong by up to ${Math.round(wrong)} minutes.`,
  };
}

const clockSeconds = (seconds: number) => {
  const s = ((seconds % 86_400) + 86_400) % 86_400;
  return `${formatMinutes(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`;
};

function watch(v: View, e: EquationYear): Outputs {
  const c = correction(v.utc, v.place);
  const parts = roundedParts(c);
  const gap = v.place.longitude - c.meridian;
  const meridian = `${Math.abs(Number(c.meridian.toFixed(2)))}°${c.meridian ? (c.meridian < 0 ? ' west' : ' east') : ''}`;
  const where =
    Math.abs(gap) < 0.005
      ? `${v.place.id ? name(v) : 'Your place'} lies on the meridian its clocks are set for`
      : `${v.place.id ? name(v) : 'Your place'} lies ${Math.abs(gap).toFixed(2)}° ${gap < 0 ? 'west' : 'east'} of the meridian its clocks are set for, ${meridian}`;
  return {
    'sum-place': formatSeconds(parts.longitude),
    'sum-place-why': where,
    'sum-date': formatSeconds(parts.equation),
    'sum-date-why': `On ${formatDate(v.civil)} the sun runs ${c.equation > 0 ? 'behind' : 'ahead of'} an even clock`,
    'sum-summer': parts.summer ? formatSeconds(parts.summer) : '0 min',
    'sum-summer-why': parts.summer ? 'Summer time' : 'No summer time on this day',
    'sum-total': clockSeconds(43_200 + parts.total),
    'eq-mark': equationMark(e, v),
    'day-out': formatDate(v.civil),
  };
}

function watchYear(v: View, e: EquationYear): Outputs {
  return {
    'eq-art': equationArt(e),
    'eq-text': extremes(e, v.civil.year),
    'eq-rows': equationRows(v.civil.year, v.place),
  };
}

const hoursText = (h: number) => {
  const m = Math.round(h * 60);
  if (m === 0) return 'no sun';
  const [a, b] = [Math.floor(m / 60), m % 60];
  return [a && `${a}\u00a0h`, b && `${b}\u00a0min`].filter(Boolean).join('\u00a0');
};

const list = (items: readonly string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

function adviceText(kind: Verdict, y: YearOfSun, v: View): string {
  const better = v.place.latitude < 0 ? 'north' : 'south';
  if (kind === 'good') return 'A good wall for a dial.';
  if (kind === 'poor')
    return `We would not hang a dial here. A wall that looks more to the ${better} gets more sun.`;
  const dark = y.months.flatMap((h, i) => (h < 1.5 ? [MONTHS[i]!] : []));
  return `A dial for part of the year. In ${list(dark)} it gets less than an hour and a half a day.`;
}

function yearText(v: View, y: YearOfSun): Outputs {
  const total = Math.round(y.total);
  const text = `Under a clear sky this wall gets ${total.toLocaleString('en-GB')} hours of sun a year. ${MONTHS[y.best]!} brings ${hoursText(y.months[y.best]!)} a day, ${MONTHS[y.worst]!} ${hoursText(y.months[y.worst]!)}.`;
  const rows = MONTHS.map((month, i) => {
    const day = litDay(v.plane, v.place, { year: v.civil.year, month: i + 1, day: 15 });
    const spans = day.spans
      .filter((s) => s.to - s.from >= 1)
      .map((s) => `${formatMinutes(s.from)} to ${formatMinutes(s.to)}`)
      .join(', ');
    return `<tr><th scope="row">${month}</th><td>${hoursText(y.months[i]!)}</td><td>${spans || 'no sun'}</td></tr>`;
  }).join('');
  return {
    'year-text': text,
    'year-advice': adviceText(verdict(y), y, v),
    'year-art': carpetArt(y, v.place.zone),
    'year-names': carpetNames(y, v),
    'year-rows': rows,
  };
}

function takeText(v: View, c: Config): Outputs {
  const g = gnomonShape(v, c);
  const kind = (hours: Config['hours']) => face(v.place, v.wall, hours, v.civil.year);
  const [sun, clock] = hourPieces(kind('solar'), kind('clock'), c);
  const missing = missingLetters(c.motto);
  const lost = missing.length
    ? ` The alphabet of the engraver has no ${escapeXml(missing.join(' '))}, so that stays out.`
    : '';
  return {
    plate: platePreview(v, c),
    'piece-solar': sun,
    'piece-clock': clock,
    'plate-size': `${c.size} mm`,
    'size-out': `${c.size} mm`,
    'take-note': `Both files are SVG at true size. The drawing is ${c.size} by ${c.size} mm, with separate layers for cutting, engraving, the slot and the fixing holes. The rod is a plate ${Math.round(g.width - 20)} mm long with a sloping edge at ${g.angle.toFixed(1)}° to the wall.${lost}`,
  };
}

function night(v: View): Outputs {
  const next = shadowAfterNight(v);
  const at = next && toCivil(next.first, v.place.zone);
  // The night belongs to the day of the page or to the next one.
  const soon = next && next.first - v.utc < 60 * 3_600_000;
  // The sun at its lowest: half a day after solar noon.
  const low = sunPosition(
    v.utc + (180 - v.sun.hourAngle) * 240_000,
    v.place.latitude,
    v.place.longitude,
  ).altitude;
  const bright =
    low > -0.833
      ? ` In truth the sun does not set in ${name(v)} on this day. This night is borrowed.`
      : '';
  return {
    'night-text': at
      ? `The dial has nothing to say until ${soon ? '' : `${formatDate(at)}, `}${formatMinutes(at.minutes)}.${bright}`
      : `No shadow will fall on this wall.${bright}`,
  };
}

/** What follows every small change. */
export const quick = (v: View, e: EquationYear, live = false): Outputs => ({
  ...rod(v),
  ...turn(v),
  ...watch(v, e),
  ...night(v),
  'year-mark': carpetMark(v, live),
});

/** What takes longer and can wait for a pause. */
export function slow(v: View, c: Config, e: EquationYear): Outputs {
  const y = yearOfSun(v.plane, v.place, v.civil.year);
  return { ...watchYear(v, e), ...yearText(v, y), ...takeText(v, c) };
}

export const equationFor = (v: View) => equationYear(v.civil.year, v.place.zone);
export const dayNumber = (v: View) => ({ day: dayOfYear(v.civil), of: daysInYear(v.civil.year) });
