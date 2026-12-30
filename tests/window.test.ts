import { describe, expect, it } from 'vitest';
import { norm180 } from '../src/core/angles.ts';
import { isLit, sunVector, wallPlane, yearArcs } from '../src/core/dial.ts';
import { wallTone, type Rgb } from '../src/core/tone.ts';
import type { Vec2 } from '../src/core/vec.ts';
import {
  FROM_ITS_END,
  hourAngleAtPoint,
  strip,
  windowDial,
  windowHours,
  windowShadow,
  type WindowDial,
} from '../src/core/window.ts';
import { clearOfRod, rodBoxes, rodPresence } from '../src/draw/wall.ts';
import { rimFor } from '../src/ui/rim.ts';

const SCREENS = [
  [1440, 900],
  [390, 844],
  [320, 568],
  [2560, 1080],
] as const;
const PLACES = [
  [54.5, 180],
  [54.5, 230],
  [50.45, 95],
  [-33.9, 0],
  [1.3, 180],
  [69.6, 350],
  [0, 90],
] as const;

const dial = (lat: number, azimuth: number, w = 1440, h = 900, lean = 0) =>
  windowDial(wallPlane(lat, { azimuth, lean }), w, h);

const hoursOf = (d: WindowDial) =>
  windowHours(d, yearArcs(d.plane), rimFor(d.width, d.height, false));

/** Distance of a point from the endless line through a shadow. */
function offLine([x, y]: Vec2, a: Vec2, b: Vec2): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / Math.hypot(dx, dy);
}

describe('the window as a dial', () => {
  it.each(PLACES)(
    'at %d degrees, wall %d: the shadow points at the numeral of its hour',
    (lat, az) => {
      for (const [w, h] of SCREENS) {
        const d = dial(lat, az, w, h);
        const hours = hoursOf(d);
        expect(hours.length).toBeGreaterThan(2);
        for (const { hour, hourAngle, at, tick } of hours) {
          expect(norm180((hour - 12) * 15 - hourAngle)).toBeCloseTo(0, 9);
          for (const dec of [-20, 0, 20]) {
            const s = windowShadow(d, sunVector(d.plane, dec, hourAngle));
            if (!s || s.strength < 0.2) continue;
            for (const p of [at, ...tick]) expect(offLine(p, s.from, s.to)).toBeLessThan(0.5);
            // And on the right side: towards the numeral, never away from it.
            const ahead =
              (at[0] - s.from[0]) * (s.to[0] - s.from[0]) +
              (at[1] - s.from[1]) * (s.to[1] - s.from[1]);
            expect(ahead).toBeGreaterThan(0);
          }
        }
      }
    },
  );

  it('keeps every numeral at the edge of the window, and none on top of another', () => {
    for (const [w, h] of SCREENS)
      for (const [lat, az] of PLACES) {
        const rim = rimFor(w, h, false);
        const hours = hoursOf(dial(lat, az, w, h));
        for (const { at } of hours) {
          const edge = Math.min(at[0], at[1], w - at[0], h - at[1]);
          expect(edge).toBeCloseTo(rim.numeral, 6);
        }
        for (const [i, a] of hours.entries())
          for (const b of hours.slice(i + 1))
            expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])).toBeGreaterThan(rim.gap);
      }
  });

  it('puts 12 straight under the rod and 9 opposite 15 on a south wall', () => {
    const hours = new Map(hoursOf(dial(54.5, 180)).map((m) => [m.hour, m.at]));
    expect(hours.get(12)![0]).toBeCloseTo(720, 9);
    expect(hours.get(9)![0] + hours.get(15)![0]).toBeCloseTo(1440, 6);
    expect(hours.get(9)![0]).toBeLessThan(720);
  });

  it('runs the other way round in the south, where the morning is on the right', () => {
    const hours = new Map(hoursOf(dial(-33.9, 0)).map((m) => [m.hour, m.at]));
    expect(hours.get(9)![0]).toBeGreaterThan(hours.get(15)![0]);
  });

  it('moves the numerals when the window changes', () => {
    const at = (w: number) => hoursOf(dial(54.5, 180, w, 900)).find((m) => m.hour === 9)!.at;
    expect(at(700)).not.toEqual(at(1440));
  });

  it('reads the hour back from a point on the shadow', () => {
    for (const [lat, az] of PLACES)
      for (let h = -170; h < 180; h += 13) {
        const d = dial(lat, az);
        const s = windowShadow(d, sunVector(d.plane, 11, h));
        if (!s) continue;
        for (const t of [0.4, 0.8]) {
          const p: Vec2 = [
            s.from[0] + (s.to[0] - s.from[0]) * t,
            s.from[1] + (s.to[1] - s.from[1]) * t,
          ];
          if (Math.hypot(p[0] - d.foot[0], p[1] - d.foot[1]) > 20 * d.out) continue;
          expect(norm180(hourAngleAtPoint(d, p) - h)).toBeCloseTo(0, 3);
        }
      }
  });

  it('has no shadow when the sun is down or behind the wall', () => {
    const d = dial(54.5, 180);
    expect(windowShadow(d, sunVector(d.plane, 0, 170))).toBeNull();
    expect(windowShadow(d, sunVector(d.plane, 23, -105))).toBeNull();
  });
});

describe('turning the wall', () => {
  const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  it.each([54.5, 69.6, 35, 1.35, 0, -34, -54.8])(
    'all the way round at latitude %d moves rod and shadow without jumps',
    (latitude) => {
      const STEP = 0.25;
      let last = dial(latitude, 0);
      for (let az = STEP; az <= 360; az += STEP) {
        const next = dial(latitude, az);
        // On an east or west wall the two ends of the rod change their names, nothing more.
        const same = Math.max(near(next.mount, last.mount), near(next.foot, last.foot));
        const other = Math.max(near(next.mount, last.foot), near(next.foot, last.mount));
        expect(Math.min(same, other), `rod at ${az}`).toBeLessThan(12);

        const sun = [15, -60, 60].map((h) => [
          windowShadow(last, sunVector(last.plane, 12, h)),
          windowShadow(next, sunVector(next.plane, 12, h)),
        ]);
        for (const [a, b] of sun) {
          if (!a || !b || Math.min(a.strength, b.strength) < 1) continue;
          // The end of a long shadow is far outside; what counts is what the window shows.
          for (const t of [0.05, 0.2, 0.4, 0.6, 0.8, 1]) {
            const p: Vec2 = [
              b.from[0] + (b.to[0] - b.from[0]) * t,
              b.from[1] + (b.to[1] - b.from[1]) * t,
            ];
            if (p[0] < 0 || p[1] < 0 || p[0] > next.width || p[1] > next.height) continue;
            expect(offLine(p, a.from, a.to), `shadow at ${az}`).toBeLessThan(20);
          }
        }
        last = next;
      }
    },
  );

  it('makes only finite numbers, for every wall on Earth', () => {
    for (let lat = -89; lat <= 89; lat += 8.9)
      for (let az = 0; az < 360; az += 15)
        for (const lean of [-30, 0, 30]) {
          const d = dial(lat, az, 390, 844, lean);
          const numbers = hoursOf(d).flatMap((m) => [...m.at, ...m.tick.flat()]);
          for (const h of [-90, 0, 50]) {
            const s = windowShadow(d, sunVector(d.plane, 10, h));
            expect(Boolean(s)).toBe(isLit(d.plane, sunVector(d.plane, 10, h)));
            if (s) numbers.push(...strip(s, 1).flat());
          }
          expect([...numbers, ...d.seenTip, ...d.foot].every(Number.isFinite)).toBe(true);
        }
  });
});

describe('the tone of the wall', () => {
  /** WCAG 2.2: relative luminance and contrast ratio. */
  const luminance = (c: Rgb) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: Rgb, b: Rgb) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const times = (a: Rgb, b: Rgb): Rgb => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

  it('keeps the writing readable at every hour, in the light and in the shadow', () => {
    for (let altitude = -30; altitude <= 90; altitude += 0.5)
      for (const light of altitude > 0 ? [0, 0.5, 1] : [0])
        for (const afternoon of [false, true]) {
          const { wall, ink, shade } = wallTone(altitude, light, afternoon);
          expect(contrast(wall, ink)).toBeGreaterThan(4.5);
          expect(contrast(times(wall, shade), times(ink, shade))).toBeGreaterThan(4.5);
        }
  });

  it('changes slowly with the sun, except once, when night falls', () => {
    let last = wallTone(-30, 0, true);
    let falls = 0;
    for (let altitude = -29.9; altitude < 60; altitude += 0.1) {
      const next = wallTone(altitude, 0, true);
      const move = Math.max(...next.wall.map((v, i) => Math.abs(v - last.wall[i]!)));
      if (move > 6) falls++;
      last = next;
    }
    expect(falls).toBe(1);
  });
});

describe('words and the rod', () => {
  const hidden = (d: WindowDial, words: { left: number; top: number; w: number; h: number }) =>
    rodBoxes(d, 0).some(
      (b) =>
        b.right > words.left &&
        b.left < words.left + words.w &&
        b.bottom > words.top &&
        b.top < words.top + words.h,
    );

  it.each([
    ['wide', 1440, 900, { left: 331, top: 306, w: 420, h: 190 }],
    ['a phone', 390, 844, { left: 82, top: 498, w: 240, h: 116 }],
  ] as const)('never lie on top of each other in the first window: %s', (_, w, h, words) => {
    const bad: string[] = [];
    for (const lat of [-54, -34, 0, 1.3, 35, 54.5, 69.6])
      for (let az = 0; az < 360; az += 10) {
        const d = dial(lat, az, w, h);
        const { left, top } = words;
        const by = clearOfRod(
          d,
          { left, top, right: left + words.w, bottom: top + words.h },
          rimFor(w, h, false).inner * 0.6,
        );
        if (!by || hidden(d, { ...words, left: left + by[0], top: top + by[1] }))
          bad.push(`${lat}/${az}`);
      }
    expect(bad).toEqual([]);
  });

  it('stay where they are on an ordinary wall', () => {
    const box = { left: 331, top: 306, right: 751, bottom: 496 };
    expect(clearOfRod(dial(54.5, 180), box, 100)).toEqual([0, 0]);
    const reading = (az: number) =>
      rodPresence(windowDial(wallPlane(54.5, { azimuth: az, lean: 0 }), 1440, 900, FROM_ITS_END));
    expect(reading(180)).toBe(1);
    // An east wall carries its rod in the middle of the window.
    expect(reading(90)).toBeLessThan(0.2);
  });
});
