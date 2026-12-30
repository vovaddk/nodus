import { describe, expect, it } from 'vitest';
import { wallPlane } from '../src/core/dial.ts';
import { alongSky, skyArt, skyNames, skyPoints } from '../src/draw/sky.ts';

const see = (latitude: number, azimuth = 180, lean = 0) => {
  const v = { plane: wallPlane(latitude, { azimuth, lean }) };
  const art = skyArt(v);
  const d = (cls: string) => new RegExp(`class="${cls}" d="([^"]*)"`).exec(art)?.[1] ?? '';
  const points = (cls: string) =>
    [...d(cls).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
  return { names: skyNames(v), all: points('sky-way'), lit: points('sky-lit') };
};

describe('the way of the sun over the horizon', () => {
  it('has its highest point at noon on the longest day', () => {
    const top = Math.min(...see(54.49).all.map((p) => p[1]));
    // 90 - 54.49 + 23.44 degrees, in a box where 90 degrees are 300 high.
    expect(top).toBeCloseTo(300 * (1 - 58.95 / 90), 1);
  });

  it('is thick only in front of an upright wall', () => {
    for (const azimuth of [90, 135, 180, 225, 270]) {
      const { lit } = see(51.5, azimuth);
      expect(lit.length).toBeGreaterThan(20);
      for (const [x] of lit) expect(Math.abs(x * 0.36 - azimuth)).toBeLessThan(90.01);
    }
  });

  it('stays in its box and is never drawn across it, from pole to pole', () => {
    for (const latitude of [-88, -66, -33.9, -0.2, 0, 1.35, 21, 54.5, 69.6, 88])
      for (const azimuth of [0, 100, 180, 300]) {
        const { plane } = { plane: wallPlane(latitude, { azimuth, lean: 10 }) };
        const art = skyArt({ plane });
        expect(art).not.toMatch(/NaN|Infinity/);
        for (const piece of art.matchAll(/M([^M"]+)/g)) {
          const p = piece[1]!.split('L').map((q) => q.split(' ').map(Number));
          p.forEach(([x, y], i) => {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(1000);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(300);
            if (i) expect(Math.abs(x! - p[i - 1]![0]!)).toBeLessThan(600);
          });
        }
      }
  });

  it('leaves out the days without a sun', () => {
    expect(see(69.6).names).not.toContain('December');
    expect(see(69.6).names).toContain('June');
    expect(see(54.5).names).toContain('December');
  });

  it('puts the noon sun in the middle, south of the equator too', () => {
    expect(alongSky(180, 51)).toBe(180);
    expect(alongSky(0, -34)).toBe(180);
    expect(skyPoints(51)).toContain('<span>north</span><span>east</span><span>south</span>');
    expect(skyPoints(-34)).toContain('<span>south</span><span>west</span><span>north</span>');
  });
});
