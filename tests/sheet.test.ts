import { describe, expect, it } from 'vitest';
import { DEFAULTS, FINISHES, placeOf, type Config } from '../src/core/config.ts';
import { townById } from '../src/core/towns.ts';
import { face } from '../src/core/view.ts';
import { missingLetters, outline, textWidth } from '../src/draw/outline.ts';
import { gnomonFile, gnomonShape, plateFile, sheet, specification } from '../src/draw/sheet.ts';

const make = (patch: Partial<Config> = {}) => {
  const c = { ...DEFAULTS, ...patch };
  return { c, f: face(c.place, c.wall, c.hours, 2027) };
};

/** Tags must open and close in order and every attribute must be quoted. */
function checkXml(text: string): string[] {
  const names: string[] = [];
  const open: string[] = [];
  const body = text.replace(/^<\?xml[^?]*\?>\s*/, '');
  const rest = body.replace(
    /<(\/?)([a-z][\w:]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g,
    (_, close: string, name: string, _attributes: string, empty: string) => {
      if (close) expect(open.pop()).toBe(name);
      else {
        names.push(name);
        if (!empty) open.push(name);
      }
      return '';
    },
  );
  expect(open).toEqual([]);
  expect(rest).not.toMatch(/[<>]/);
  expect(rest.replace(/&(amp|lt|gt|quot|#39);/g, '')).not.toContain('&');
  expect(text).not.toMatch(/NaN|Infinity|undefined|null/);
  return names;
}

const layers = (text: string) =>
  [...text.matchAll(/<g id="([\w-]+)" inkscape:groupmode="layer"/g)].map((m) => m[1]);

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('the file of the dial', () => {
  it('is well formed, in millimetres, with a layer for each kind of work', () => {
    const { c, f } = make({ size: 750 });
    const text = plateFile(f, c);
    checkXml(text);
    expect(text).toContain('width="750mm" height="750mm" viewBox="0 0 750 750"');
    expect(layers(text)).toEqual(['cut', 'engrave', 'gnomon-slot', 'fixing-holes']);
  });

  const walls = [0, 45, 90, 135, 180, 225, 270, 315];
  const towns = ['whitby', 'tromso', 'singapore', 'sydney', 'quito'];

  it.each(towns.filter((t) => townById(t)))('stays on the plate for every wall in %s', (id) => {
    for (const azimuth of walls)
      for (const lean of [-30, 0, 30]) {
        const { c, f } = make({ place: placeOf(townById(id)!), wall: { azimuth, lean } });
        const text = plateFile(f, c);
        checkXml(text);
        for (const [, d] of text.matchAll(/ d="([^"]+)"/g))
          for (const x of numbers(d!)) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(c.size);
          }
      }
  });

  it('escapes the motto and draws it as outlines', () => {
    const { c, f } = make({ motto: '</svg><script>&"' });
    const text = plateFile(f, c);
    expect(checkXml(text)).not.toContain('script');
    expect(text).toContain('&lt;/SVG&gt;&lt;SCRIPT&gt;&amp;&quot;');
    expect(text).not.toContain('<text');
  });

  it('carries the analemma only on a clock-time dial', () => {
    const solar = make();
    const clock = make({ hours: 'clock' });
    expect(plateFile(solar.f, solar.c)).not.toContain('id="analemma"');
    expect(plateFile(clock.f, clock.c)).toContain('id="analemma"');
  });
});

describe('the gnomon', () => {
  it('has the angle of the style between its long edge and the face', () => {
    const { c, f } = make();
    const g = gnomonShape(f, c);
    const [a, b] = g.outline;
    const angle = Math.abs((Math.atan2(b![1] - a![1], b![0] - a![0]) * 180) / Math.PI);
    expect(Math.min(angle, 180 - angle)).toBeCloseTo(f.plate.angle, 6);
    expect(Math.hypot(b![0] - a![0], b![1] - a![1])).toBeCloseTo(g.edge, 6);
  });

  it('puts the nodus on the edge, at the height the dial was drawn for', () => {
    const { c, f } = make({ size: 1200 });
    const g = gnomonShape(f, c);
    const [a, b] = g.outline;
    const t = (g.nodus[0] - a![0]) / (b![0] - a![0]);
    expect(a![1] + (b![1] - a![1]) * t).toBeCloseTo(g.nodus[1], 6);
    expect(g.base - g.nodus[1]).toBeCloseTo(sheet(f, c).nodus, 6);
  });

  it('fits the slot with a little play', () => {
    const { c, f } = make();
    const s = sheet(f, c);
    const [a, b, , d] = s.slot;
    const length = Math.hypot(b![0] - a![0], b![1] - a![1]);
    const width = Math.hypot(d![0] - a![0], d![1] - a![1]);
    const foot = gnomonShape(f, c).outline;
    expect(length - Math.abs(foot[2]![0] - foot[5]![0])).toBeCloseTo(0.4, 6);
    expect(width).toBeCloseTo(3.2, 6);
  });

  it.each(FINISHES)('makes a well-formed file for %s', (finish) => {
    const { c, f } = make({ finish });
    const text = gnomonFile(f, c);
    checkXml(text);
    expect(layers(text)).toEqual(['cut', 'marks']);
    const g = gnomonShape(f, c);
    for (const [x, y] of g.outline) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(g.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(g.height);
    }
  });

  it('scales with the plate', () => {
    const one = make({ size: 600 });
    const two = make({ size: 1200 });
    expect(gnomonShape(two.f, two.c).edge / gnomonShape(one.f, one.c).edge).toBeCloseTo(2, 9);
  });
});

describe('text as outlines', () => {
  it('is centred and as wide as promised', () => {
    const xs = numbers(outline('HH', [500, 100], 60)).filter((_, i) => i % 2 === 0);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(500, 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(textWidth('HH', 60));
  });

  it('knows Ukrainian capitals and names what it lacks, once', () => {
    expect(missingLetters('Їжак і ґанок, є')).toEqual([]);
    expect(missingLetters('日日 A')).toEqual(['日']);
  });
});

it('writes the order as plain text', () => {
  const { c, f } = make({ motto: 'Lente hora', wall: { azimuth: 200, lean: 5 } });
  expect(
    specification(f, c)
      .split('\n')
      .map((l) => l.split(':')[0]),
  ).toEqual(['Place', 'Wall', 'Hours', 'Finish', 'Size', 'Gnomon', 'Motto']);
  expect(specification(f, c)).toContain('leans 5 degrees back');
});
