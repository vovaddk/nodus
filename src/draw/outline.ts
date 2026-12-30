/** Text as outlines, for files that must not depend on a font. */
import type { Vec2 } from '../core/vec.ts';
import data from './glyphs.json' with { type: 'json' };

const glyphs = data.glyphs as unknown as Record<string, readonly [advance: number, d: string]>;

const f = (x: number) => String(Math.round(x * 100) / 100 || 0);

/** Letters that the cutting alphabet does not have, each one once. */
export const missingLetters = (text: string): string[] => [
  ...new Set(Array.from(text.toLocaleUpperCase('en')).filter((c) => !(c in glyphs))),
];

export const textWidth = (text: string, size: number, spacing = 0) => {
  const letters = Array.from(text.toLocaleUpperCase('en')).filter((c) => c in glyphs);
  const units = letters.reduce((sum, c) => sum + glyphs[c]![0], 0) / data.unitsPerEm;
  return (units + spacing * Math.max(0, letters.length - 1)) * size;
};

/** One path for a line of capitals, centred on a point. `size` is the em, as in CSS. */
export function outline(text: string, [cx, cy]: Vec2, size: number, spacing = 0): string {
  const k = size / data.unitsPerEm;
  let x = cx - textWidth(text, size, spacing) / 2;
  const y = cy + (data.capHeight / 2) * k;
  let out = '';
  for (const c of text.toLocaleUpperCase('en')) {
    const glyph = glyphs[c];
    if (!glyph) continue;
    const from = x;
    out += glyph[1].replace(/[MLQC]([-\d ]+)/g, (part, args: string) => {
      const v = args.split(' ').map(Number);
      const moved = v.map((value, i) => f(i % 2 ? y - value * k : from + value * k));
      return part[0]! + moved.join(' ');
    });
    x += (glyph[0] / data.unitsPerEm + spacing) * size;
  }
  return out;
}
