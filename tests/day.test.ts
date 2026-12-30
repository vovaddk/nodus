import { describe, expect, it } from 'vitest';
import { analemma } from '../src/core/analemma.ts';
import { misreading, worstMisreading } from '../src/core/advice.ts';
import { fromCivil, fromDayOfYear } from '../src/core/clock.ts';
import { placeOf } from '../src/core/config.ts';
import { correction, formatSeconds, roundedParts } from '../src/core/correction.ts';
import { readingAt, scrollMinutes, SECTIONS } from '../src/core/daytime.ts';
import { hourMarks, wallPlane, yearArcs } from '../src/core/dial.ts';
import { litDay, nextLitDay, verdict, yearOfSun } from '../src/core/exposure.ts';
import { townById } from '../src/core/towns.ts';
import { compassPoint, face, formatCoordinates, nextShadow, view } from '../src/core/view.ts';
import { areaNames, areaOf, equationYear } from '../src/draw/charts.ts';

const town = (id: string) => placeOf(townById(id)!);
const south = { azimuth: 180, lean: 0 };

describe('the equation of time over a year', () => {
  // Meeus, Astronomical Algorithms, chapter 28, gives the four extremes for about the year 2000:
  // -14.2 min in mid February, +3.7 in mid May, -6.5 in late July, +16.4 in early November.
  const e = equationYear(2027, 'Europe/London');
  const extreme = (from: number, to: number, sign: 1 | -1) =>
    sign * Math.max(...e.days.slice(from - 1, to).map((m) => m * sign));

  it('has the four published extremes', () => {
    expect(extreme(1, 90, -1)).toBeCloseTo(-14.2, 0);
    expect(extreme(100, 165, 1)).toBeCloseTo(3.7, 0);
    expect(extreme(170, 240, -1)).toBeCloseTo(-6.5, 0);
    expect(extreme(250, 365, 1)).toBeCloseTo(16.4, 0);
  });

  it('puts the largest ones in the published weeks', () => {
    const slow = fromDayOfYear(2027, e.slow.day);
    const fast = fromDayOfYear(2027, e.fast.day);
    expect([slow.month, slow.day >= 9 && slow.day <= 14]).toEqual([2, true]);
    expect([fast.month, fast.day <= 6]).toEqual([11, true]);
  });
});

describe('why the watch disagrees', () => {
  it('adds up to the second everywhere, all year', () => {
    for (const id of ['whitby', 'kyiv', 'sydney', 'tromso', 'singapore'])
      for (let day = 1; day < 366; day += 13) {
        const place = town(id);
        const utc = fromCivil({ ...fromDayOfYear(2027, day), minutes: 700 }, place.zone);
        const p = roundedParts(correction(utc, place));
        expect(p.longitude + p.equation + p.summer).toBe(p.total);
      }
  });

  it('counts summer time in the south as well', () => {
    const place = town('sydney');
    const at = (month: number) =>
      correction(fromCivil({ year: 2027, month, day: 10, minutes: 700 }, place.zone), place).summer;
    expect([at(1), at(7)]).toEqual([60, 0]);
  });

  it.each([
    [0, '0 min'],
    [548, '+9 min 08 s'],
    [-61, '−1 min 01 s'],
    [3600, '+1 h'],
    [5405, '+1 h 30 min 05 s'],
  ])('%d seconds read %s', (seconds, text) => {
    expect(formatSeconds(seconds)).toBe(text);
  });
});

describe('the analemma', () => {
  const place = town('whitby');
  const f = face(place, south, 'clock', 2027);

  it('is a closed curve on the 12 line of a south wall', () => {
    expect(f.eight?.hour).toBe(12);
    expect(f.eight?.lines).toHaveLength(1);
    const line = f.eight!.lines[0]!;
    const [a, b] = [line[0]!, line[line.length - 1]!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.05);
  });

  it('is where the ball throws its shadow at that minute on the clock', () => {
    const utc = Date.UTC(2027, 1, 10, 12);
    const v = view(f, place, utc, 'clock');
    // The mean sun is on the line; the true sun is late by the equation of time.
    expect(v.reading - 720).toBeCloseTo(v.sun.equationOfTime, 1);
  });

  it('is missing where the wall never has the sun', () => {
    const plane = wallPlane(54.5, { azimuth: 0, lean: 0 });
    expect(analemma(plane, place, 2027, [])).toBeNull();
    const marks = hourMarks(yearArcs(plane));
    expect(analemma(plane, place, 2027, marks)?.hour).not.toBe(12);
  });
});

describe('the sun on a wall', () => {
  it('gives a south wall at the equinox all twelve hours and a north wall none', () => {
    const place = town('whitby');
    const date = { year: 2027, month: 3, day: 20 };
    expect(litDay(wallPlane(place.latitude, south), place, date).hours).toBeCloseTo(12, 0);
    expect(
      litDay(wallPlane(place.latitude, { azimuth: 0, lean: 0 }), place, date).hours,
    ).toBeLessThan(0.2);
  });

  it('is fair about north walls: poor at home, good in Sydney', () => {
    const year = (id: string) =>
      yearOfSun(wallPlane(town(id).latitude, { azimuth: 0, lean: 0 }), town(id), 2027);
    expect(verdict(year('whitby'))).toBe('poor');
    expect(verdict(year('sydney'))).toBe('good');
  });

  it('finds the first sun after the polar night', () => {
    const place = town('tromso');
    const next = nextLitDay(wallPlane(place.latitude, south), place, {
      year: 2027,
      month: 12,
      day: 1,
    });
    expect(next?.date.year).toBe(2028);
    expect(next?.date.month).toBe(1);
  });
});

describe('the numerals as places on the page', () => {
  it.each(['whitby', 'kyiv', 'sydney', 'singapore'])('12 is where the sum begins: %s', (id) => {
    const place = town(id);
    for (const month of [1, 4, 7, 11]) {
      const { daylight } = litDay(wallPlane(place.latitude, south), place, {
        year: 2027,
        month,
        day: 12,
      });
      const noon = (daylight!.from + daylight!.to) / 2;
      expect(SECTIONS[readingAt(daylight, 900, noon).section]).toBe('watch');
    }
  });
});

describe('the next shadow', () => {
  const place = town('whitby');
  const f = face(place, south, 'solar', 2027);
  const lit = (utc: number) => view(f, place, utc, 'solar').lit;

  it('is not needed while there is one', () => {
    expect(nextShadow(f, place, Date.UTC(2027, 5, 1, 11))).toBeNull();
  });

  it.each([
    ['at night', Date.UTC(2027, 5, 1, 23)],
    ['in the last hours of a year', Date.UTC(2027, 11, 31, 22)],
    ['early, when the sun is still behind the wall', Date.UTC(2027, 5, 21, 5)],
    ['late, when it is behind the wall again', Date.UTC(2027, 5, 21, 18, 30)],
  ])('comes within two days %s', (_, now) => {
    expect(lit(now)).toBe(false);
    const next = nextShadow(f, place, now)!;
    expect(next.first).toBeGreaterThan(now);
    expect(next.first - now).toBeLessThan(24 * 3_600_000);
    expect(lit(next.first + 60_000)).toBe(true);
    expect(lit(next.first - 180_000)).toBe(false);
    expect(lit(next.clear)).toBe(true);
  });

  it('is found for a north wall that sees the sun again in spring', () => {
    const north = face(place, { azimuth: 0, lean: 0 }, 'solar', 2027);
    const next = nextShadow(north, place, Date.UTC(2027, 0, 12, 12))!;
    expect(new Date(next.first).getUTCMonth()).toBe(2);
  });

  it('is found after the polar night', () => {
    const tromso = town('tromso');
    const g = face(tromso, south, 'solar', 2027);
    const next = nextShadow(g, tromso, Date.UTC(2027, 11, 1, 12))!;
    expect(new Date(next.first).getUTCMonth()).toBe(0);
  });
});

describe('a wall that is measured wrongly', () => {
  const plane = wallPlane(54.5, south);

  it('reads right when the direction is right', () => {
    expect(misreading(plane, 10, 30, 0)).toBeCloseTo(0, 9);
  });

  it('is wrong by minutes for one degree, more for more', () => {
    const one = worstMisreading(plane, 0, 1);
    expect(one).toBeGreaterThan(2);
    expect(one).toBeLessThan(8);
    expect(worstMisreading(plane, 0, 2)).toBeGreaterThan(one * 1.8);
  });
});

describe('the day in the scroll', () => {
  const daylight = { from: 300, to: 1260 };

  it.each([0, 300, 700, 1200, 1439])(
    'goes to the morning from minute %d, then forward',
    (start) => {
      // By day the shadow swings back, so the page does not turn dark on the way.
      const swing = [0, 0.25, 0.5, 0.75, 1].map((read) =>
        scrollMinutes(daylight, start, { section: -1, read }),
      );
      if (start >= daylight.from && start <= daylight.to)
        for (const m of swing) {
          expect(m).toBeGreaterThanOrEqual(daylight.from);
          expect(m).toBeLessThanOrEqual(daylight.to);
        }
      else expect(swing).toEqual(swing.toSorted((a, b) => a - b));
      let last = swing.at(-1)!;
      for (const section of SECTIONS.keys()) {
        for (const read of [0, 0.25, 0.5, 0.75, 1]) {
          const m = scrollMinutes(daylight, start, { section, read });
          expect(m).toBeGreaterThanOrEqual(last);
          last = m;
        }
        expect(scrollMinutes(daylight, start, { section, read: 0 })).toBe(
          scrollMinutes(daylight, start, { section: section - 1, read: 1 }),
        );
      }
      expect(last).toBeGreaterThan(daylight.to);
      expect(last - start).toBeLessThan(2880);
    },
  );

  it('stays at the first moment at the top, and copes without a sunrise', () => {
    expect(scrollMinutes(daylight, 777, { section: -1, read: 0.1 })).toBe(777);
    expect(scrollMinutes(null, 0, { section: 2, read: 0.5 })).toBeGreaterThan(360);
  });

  it('finds the place on the page for an hour, and the hour for the place', () => {
    for (const start of [100, 700, 1300])
      for (let m = 450; m < 1440; m += 50) {
        const at = readingAt(daylight, start, m);
        expect(scrollMinutes(daylight, start, at) % 1440).toBeCloseTo(m, 6);
      }
    expect(readingAt(daylight, 700, 310)).toEqual({ section: 0, read: 0 });
  });
});

it('names directions and coordinates in words', () => {
  expect([0, 200, 359, 247.5].map(compassPoint)).toEqual([
    'north',
    'south-southwest',
    'north',
    'west-southwest',
  ]);
  expect(formatCoordinates({ latitude: -33.868, longitude: -0.004 })).toBe('33.87° S, 0.00° W');
});

describe('the names in the picture of the year', () => {
  const at = (id: string, azimuth: number, lean = 0) => {
    const place = town(id);
    const f = face(place, { azimuth, lean }, 'solar', 2027);
    return { v: view(f, place, Date.UTC(2027, 4, 12, 11), 'solar'), place };
  };

  it.each([
    ['kyiv', 180],
    ['kyiv', 100],
    ['kyiv', 260],
    ['london', 0],
    ['bergen', 150],
    ['sydney', 0],
    ['singapore', 90],
  ])('stand inside their areas in %s, wall %d', (id, azimuth) => {
    const { v, place } = at(id, azimuth);
    const year = yearOfSun(v.plane, place, 2027);
    const names = areaNames(year, v);
    expect(names.map((x) => x.area)).toContain('night');
    for (const { area, day, minute } of names)
      for (const i of [day - 30, day, day + 30]) {
        const inside = areaOf(year.days[i]!, area, place.zone).some(
          (s) => s.from <= minute - 25 && s.to >= minute + 25,
        );
        expect(inside, `${area} on day ${i}`).toBe(true);
      }
  });

  it('names all three areas for a south wall in Kyiv', () => {
    const { v, place } = at('kyiv', 180);
    const names = areaNames(yearOfSun(v.plane, place, 2027), v);
    expect(names.map((x) => x.area)).toEqual(['lit', 'shade', 'night']);
  });
});
