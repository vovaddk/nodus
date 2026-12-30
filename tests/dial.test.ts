import { describe, expect, it } from 'vitest';
import { atan2d, cosd, norm180, sind, tand } from '../src/core/angles.ts';
import { arcLength, inArcs } from '../src/core/arcs.ts';
import {
  dateCurve,
  dialCentre,
  facing,
  fitCircle,
  gnomon,
  hourLine,
  hourMarks,
  isLit,
  litArcs,
  shadowOf,
  styleHeight,
  sunVector,
  wallPlane,
  yearArcs,
} from '../src/core/dial.ts';
import { altAz, OBLIQUITY } from '../src/core/solar.ts';

const plane = (latitude: number, azimuth: number, lean = 0) =>
  wallPlane(latitude, { azimuth, lean });

/** Angle on the wall from straight down, anticlockwise, of the hour line through the centre. */
function lineAngle(latitude: number, azimuth: number, hourAngle: number): number {
  const p = plane(latitude, azimuth);
  const centre = dialCentre(p)!;
  const [a, b] = hourLine(p, hourAngle)!;
  const outer = Math.hypot(b[0] - centre[0], b[1] - centre[1]) > 0.01 ? b : a;
  return atan2d(outer[0] - centre[0], -(outer[1] - centre[1]));
}

describe('against the textbook formulas for a vertical declining dial', () => {
  /*
   * d is the declination of the wall, positive to the west, h the hour angle:
   *   tan X = cos(lat) tan h / (cos d + sin d sin(lat) tan h)
   *   tan SD = sin d / tan(lat)     sin SH = cos(lat) cos d
   * C. Sabanski, The Sundial Primer, https://mysundial.ca/tsp/vertical_declining_sundial.html;
   * the same as Rohr 1996 and Waugh 1973, quoted in Wikipedia, "Sundial".
   */
  const cases = [
    [51.5, 0],
    [51.5, 25],
    [51.5, -40],
    [44.23, 42.2],
    [35, 70],
    [60, -65],
  ] as const;

  it.each(cases)('hour lines at latitude %d, wall declining %d', (lat, d) => {
    for (const h of [-60, -45, -30, -15, 0, 15, 30, 45, 60]) {
      const p = plane(lat, 180 + d);
      if (!hourLine(p, h)) continue;
      const x = atan2d(cosd(lat) * sind(h), cosd(d) * cosd(h) + sind(d) * sind(lat) * sind(h));
      expect(norm180(lineAngle(lat, 180 + d, h) - x)).toBeCloseTo(0, 6);
    }
  });

  it.each(cases)('substyle and style at latitude %d, wall declining %d', (lat, d) => {
    const p = plane(lat, 180 + d);
    const centre = dialCentre(p)!;
    // The nodus stands over the origin, so the substyle runs from the centre to the origin.
    const substyle = atan2d(-centre[0], centre[1]);
    expect(substyle).toBeCloseTo(atan2d(sind(d), tand(lat)), 9);
    expect(sind(styleHeight(p))).toBeCloseTo(cosd(lat) * cosd(d), 12);
  });

  it('agrees with the worked example of Wigham Richardson: 52 north, 20 degrees off south', () => {
    // https://en.wikipedia.org/wiki/Schema_for_vertical_declining_dials: sin SH = cos 20 cos 52.
    const p = plane(52, 200);
    const centre = dialCentre(p)!;
    expect(atan2d(-centre[0], centre[1])).toBeCloseTo(15.0, 0);
    expect(styleHeight(p)).toBeCloseTo(35.35, 1);
  });

  it('a south wall is symmetrical: 9 and 15 o’clock at the same angle', () => {
    expect(lineAngle(51.5, 180, -45)).toBeCloseTo(-lineAngle(51.5, 180, 45), 9);
    // tan X = cos(lat) tan h
    expect(tand(lineAngle(51.5, 180, 45))).toBeCloseTo(cosd(51.5), 9);
  });
});

describe('shadow geometry', () => {
  it('sun vectors agree with altitude and azimuth', () => {
    for (const lat of [-66, -20, 0, 35, 80])
      for (const h of [-170, -60, 5, 95]) {
        const s = sunVector(plane(lat, 180), 12, h);
        const { altitude, azimuth } = altAz(lat, 12, h);
        expect(s[2]).toBeCloseTo(sind(altitude), 9);
        expect(s[0]).toBeCloseTo(cosd(altitude) * sind(azimuth), 9);
        expect(s[1]).toBeCloseTo(cosd(altitude) * cosd(azimuth), 9);
      }
  });

  it('shadow of a point, checked by hand: sun due south at 45 degrees on a south wall', () => {
    const [x, y] = shadowOf(plane(45, 180), [0, -Math.SQRT1_2, Math.SQRT1_2]);
    expect(x).toBeCloseTo(0, 12);
    expect(y).toBeCloseTo(-1, 12);
  });

  it('all shadows at one hour angle fall on one line, whatever the lean', () => {
    for (const [lat, az, lean] of [
      [51, 200, 0],
      [51, 130, 20],
      [-34, 20, -15],
      [10, 90, 30],
    ] as const) {
      const p = plane(lat, az, lean);
      for (const { hourAngle } of hourMarks(yearArcs(p))) {
        const pts = [-23, -10, 0, 10, 23]
          .map((d) => sunVector(p, d, hourAngle))
          .filter((s) => facing(p, s) > 0.05)
          .map((s) => shadowOf(p, s));
        if (pts.length < 3) continue;
        const [a, b] = [pts[0]!, pts[pts.length - 1]!];
        for (const q of pts) {
          const off = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
          expect(Math.abs(off)).toBeLessThan(1e-6 * (1 + Math.hypot(...b) ** 2));
        }
      }
    }
  });

  it('the shadow of the style points along the hour line', () => {
    const p = plane(51, 215);
    const plate = gnomon(p);
    const sun = sunVector(p, 10, 40);
    const [root, tip] = plate.profile.map(([u, z]) =>
      shadowOf(p, sun, [plate.along[0] * u, plate.along[1] * u], z),
    );
    const nodus = shadowOf(p, sun);
    const cross =
      (tip![0] - root![0]) * (nodus[1] - root![1]) - (tip![1] - root![1]) * (nodus[0] - root![0]);
    expect(Math.abs(cross)).toBeLessThan(1e-9);
    expect(plate.reachesCentre).toBe(true);
    expect(root![0]).toBeCloseTo(dialCentre(p)![0], 9);
  });

  it('the equinox line is straight and the solstice lines are conics on either side of it', () => {
    const p = plane(48, 205);
    const line = dateCurve(p, 0).flat();
    const [a, b] = [line[0]!, line[line.length - 1]!];
    for (const q of line) {
      const off = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      expect(Math.abs(off) / Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(1e-9);
    }
    // Every point of a solstice curve keeps the angle between ray and style: that is a cone.
    for (const [x, y] of dateCurve(p, OBLIQUITY).flat()) {
      const ray = [0, 1, 2].map((i) => p.normal[i]! - x * p.right[i]! - y * p.up[i]!);
      const cos = ray.reduce((s, r, i) => s + r * p.pole[i]!, 0) / Math.hypot(...ray);
      expect(cos).toBeCloseTo(sind(OBLIQUITY), 9);
    }
  });
});

describe('when the sun reaches a wall', () => {
  /** Walls and days from pole to pole, on both sides of the tropics. */
  const cases = [-78, -54.8, -34, -10, 0, 1.35, 21.3, 51.5, 69.6, 88].flatMap((lat) =>
    [0, 45, 90, 170, 180, 262].flatMap((az) =>
      [-20, 0, 30].flatMap((lean) =>
        [-23.44, -8, 0.3, 15, 23.44].map((dec) => ({ lat, az, lean, dec })),
      ),
    ),
  );

  it('exact arcs agree with looking every two degrees, and end where the light ends', () => {
    const wrong: string[] = [];
    let ends = 0;
    for (const { lat, az, lean, dec } of cases) {
      const p = plane(lat, az, lean);
      const arcs = litArcs(p, dec);
      const check = (h: number) => {
        if (isLit(p, sunVector(p, dec, h)) !== inArcs(arcs, h))
          wrong.push(`latitude ${lat}, wall ${az}/${lean}, sun ${dec}, hour angle ${h}`);
      };
      for (let h = -179; h < 180; h += 2) check(h);
      // One second of time before and after every beginning and end.
      for (const end of arcs.flatMap((a) => [a.from, a.to])) {
        ends++;
        check(end - 1 / 240);
        check(end + 1 / 240);
      }
    }
    expect(wrong).toEqual([]);
    expect(cases).toHaveLength(900);
    expect(ends).toBeGreaterThan(1000);
  });

  it('a south wall at the equinox has the sun from 6 to 18 solar time', () => {
    const [arc, ...rest] = litArcs(plane(51.5, 180), 0);
    expect(rest).toHaveLength(0);
    expect(arc!.from).toBeCloseTo(-90, 6);
    expect(arc!.to).toBeCloseTo(90, 6);
  });

  it('a north wall in England is dark in winter and gets two visits a day in summer', () => {
    const p = plane(51.5, 0);
    expect(litArcs(p, -OBLIQUITY)).toHaveLength(0);
    expect(litArcs(p, -0.01)).toHaveLength(0);
    const june = litArcs(p, OBLIQUITY);
    expect(june).toHaveLength(2);
    // Leaves the wall when it crosses due east: cos h = tan(dec) / tan(lat).
    expect(june[0]!.to).toBeCloseTo(
      -atan2d(Math.sqrt(1 - (tand(OBLIQUITY) / tand(51.5)) ** 2), tand(OBLIQUITY) / tand(51.5)),
      6,
    );
  });

  it('mirrors for the southern hemisphere', () => {
    const north = litArcs(plane(40, 150), 20);
    const south = litArcs(plane(-40, 30), -20);
    expect(arcLength(south)).toBeCloseTo(arcLength(north), 6);
    const a = dialCentre(plane(40, 180))!;
    const b = dialCentre(plane(-40, 0))!;
    expect(b[1]).toBeCloseTo(a[1], 9);
    expect(b[1]).toBeGreaterThan(0);
  });

  it('shines all night on a north wall in Tromsø at midsummer', () => {
    const p = plane(69.65, 0);
    expect(inArcs(litArcs(p, OBLIQUITY), 180)).toBe(true);
    expect(hourMarks(yearArcs(p)).some((m) => m.hour === 0)).toBe(true);
  });

  it('no wall on Earth is without the sun on every day of the year', () => {
    for (let lat = -88; lat <= 88; lat += 8)
      for (let az = 0; az < 360; az += 30)
        for (const lean of [-30, 0, 30]) {
          const best = Math.max(
            ...[-23.4, 0, 23.4].map((d) => arcLength(litArcs(plane(lat, az, lean), d)) / 15),
          );
          expect(best, `${lat} ${az} ${lean}`).toBeGreaterThan(2);
        }
  });

  it('a wall in Singapore faces the sun for one half of the year only', () => {
    const p = plane(1.35, 180);
    expect(arcLength(litArcs(p, -20))).toBeGreaterThan(150);
    expect(arcLength(litArcs(p, 20))).toBeLessThan(5);
  });
});

describe('drawing', () => {
  it.each([51.5, 69.6, 35, 1.35, -34, -54.8])(
    'turning the wall all the way round at latitude %d moves the frame without jumps',
    (latitude) => {
      let last = fitCircle(plane(latitude, 0));
      for (let az = 0.5; az <= 360; az += 0.5) {
        const next = fitCircle(plane(latitude, az));
        const move = Math.hypot(next.x - last.x, next.y - last.y, next.r - last.r);
        expect(move, `at ${az}`).toBeLessThan(0.12);
        last = next;
      }
    },
  );

  it.each(Array.from({ length: 21 }, (_, i) => Math.round((-89 + i * 8.9) * 10) / 10))(
    'makes only finite numbers at latitude %d, for every wall',
    (latitude) => {
      for (let az = 0; az < 360; az += 15)
        for (const lean of [-30, 0, 30]) {
          const p = plane(latitude, az, lean);
          const all = [
            ...gnomon(p).profile,
            ...hourMarks(yearArcs(p)).flatMap((m) => hourLine(p, m.hourAngle) ?? []),
            shadowOf(p, sunVector(p, 10, 20)),
          ].flat();
          expect(all.every(Number.isFinite)).toBe(true);
          const c = fitCircle(p);
          expect(c.r).toBeGreaterThan(0.5);
          expect(c.r).toBeLessThan(5);
        }
    },
  );
});
