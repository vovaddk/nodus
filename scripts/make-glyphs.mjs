/**
 * Takes the outlines of the capitals, figures and signs from Jost at one weight, so that the
 * numerals and the motto in the drawings are shapes and not text that needs a font.
 * Run with `npm run glyphs`; the result is in the repository.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';

const WEIGHT = 700;
const file = (subset) =>
  fileURLToPath(
    import.meta.resolve(`@fontsource-variable/jost/files/jost-${subset}-wght-normal.woff2`),
  );
const fonts = ['latin', 'latin-ext', 'cyrillic'].map((s) =>
  fontkit.openSync(file(s)).getVariation({ wght: WEIGHT }),
);

const range = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const wanted = [
  ...range(0x20, 0x5a),
  ...range(0xc0, 0x17e),
  ...range(0x400, 0x42f),
  ...'·°×’‘“”«»–—…ẞ№ҐȘȚ',
].filter((c) => c === c.toUpperCase());

const glyphs = {};
for (const char of wanted) {
  const font = fonts.find((f) => f.hasGlyphForCodePoint(char.codePointAt(0)));
  if (!font) continue;
  const glyph = font.glyphForCodePoint(char.codePointAt(0));
  const letter = {
    moveTo: 'M',
    lineTo: 'L',
    quadraticCurveTo: 'Q',
    bezierCurveTo: 'C',
    closePath: 'Z',
  };
  const d = glyph.path.commands
    .map(({ command, args }) => letter[command] + args.map((x) => Math.round(x)).join(' '))
    .join('');
  glyphs[char] = [Math.round(glyph.advanceWidth), d];
}

// Jost has no Ukrainian letters. Three are twins of letters it has, one is Г with its horn.
const twins = { І: 'I', Ї: 'Ï', Ј: 'J', Ѕ: 'S' };
for (const [char, twin] of Object.entries(twins)) glyphs[char] = glyphs[twin];
const [width, e] = glyphs['Э'];
glyphs['Є'] = [
  width,
  e.replace(
    /[MLQC]([-\d ]+)/g,
    (part, args) =>
      part[0] +
      args
        .split(' ')
        .map((v, i) => (i % 2 ? v : width - v))
        .join(' '),
  ),
];
glyphs['Ґ'] = [glyphs['Г'][0], 'M80 700L80 0L249 0L249 549L496 549L496 830L350 830L350 700Z'];

const out = { unitsPerEm: fonts[0].unitsPerEm, capHeight: Math.round(fonts[0].capHeight), glyphs };
writeFileSync(new URL('../src/draw/glyphs.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${Object.keys(glyphs).length} glyphs, ${JSON.stringify(out).length} bytes`);
