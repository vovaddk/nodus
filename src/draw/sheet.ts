/**
 * The drawings for the workshop, in millimetres. The preview on the page and the files are made
 * from the same shapes.
 */

import type { Config, Finish } from '../core/config.ts';
import { dateCurve, hourLine } from '../core/dial.ts';
import { OBLIQUITY } from '../core/solar.ts';
import type { Vec2 } from '../core/vec.ts';
import { compassPoint, formatCoordinates, type Face } from '../core/view.ts';
import {
  clipLine,
  eightLines,
  numeralSpot,
  numerals,
  toDrawing,
  unit,
  type Panel,
} from './dial.ts';
import { outline, textWidth } from './outline.ts';
import { escapeXml, line, n, path, poly } from './svg.ts';

const FINISH_NAMES: Record<Finish, string> = {
  painted: 'Painted on plaster',
  slate: 'Cut in slate',
  metal: 'Cut from sheet metal',
};

/** Thickness of the plate, or how deep the foot of the gnomon goes into a painted wall. */
const DEPTH: Record<Finish, number> = { painted: 60, slate: 20, metal: 3 };
const GNOMON_SHEET = 3;
const PLAY = 0.2;
const FIXING_HOLE = 4;

export interface Sheet {
  size: number;
  finish: Finish;
  depth: number;
  /** Height of the nodus over the face, in millimetres. */
  nodus: number;
  /** The middle of the painted field on the plate, and half its sides. */
  middle: Vec2;
  panel: Panel;
  hours: Vec2[][];
  curves: Vec2[][];
  /** The analemma, on a dial that shows clock time. */
  eight: Vec2[][];
  lettering: string[];
  slot: Vec2[];
  holes: Vec2[];
}

/** The painted field with its numerals, on a plate of this size. */
function field(f: Face, s: number) {
  const figure = s * 0.058;
  const panel: Panel = [s * 0.375, s * 0.365];
  const middle: Vec2 = [s / 2, s * 0.115 + panel[1]];
  const map = toDrawing(f, panel);
  const move = ([x, y]: Vec2): Vec2 => [x + middle[0], y + middle[1]];
  return { figure, panel, middle, map, move, marks: numerals(f, panel, figure * 1.25) };
}

const SPACING = 0.04;
/** Where the middle of the motto stands, as a share of the plate. */
export const MOTTO_AT = 0.945;

/** Size of the motto as a share of the plate: long words are cut smaller. */
export const mottoSize = (motto: string) =>
  Math.min(0.05, 0.8 / Math.max(textWidth(motto, 1, SPACING), 0.01));

export function sheet(f: Face, c: Config): Sheet {
  const s = c.size;
  const { figure, panel, middle, map, move, marks } = field(f, s);

  const hours = marks.flatMap(({ hourAngle }) => {
    const ends = hourLine(f.plane, hourAngle);
    if (!ends) return [];
    return clipLine(ends.map(map), panel).map((l) => l.map(move));
  });
  const curves = [-OBLIQUITY, 0, OBLIQUITY].flatMap((d) =>
    dateCurve(f.plane, d).flatMap((l) => clipLine(l.map(map), panel).map((p) => p.map(move))),
  );

  const motto = c.motto.trim();

  const { along, profile } = f.plate;
  const at = (u: number, across: number): Vec2 => {
    const [x, y] = map([along[0] * u, along[1] * u]);
    return move([x + along[1] * across, y + along[0] * across]);
  };
  const k = unit(f, panel);
  const [a, b] = [profile[2][0] - PLAY / k, profile[3][0] + PLAY / k];
  const half = (GNOMON_SHEET + PLAY) / 2;
  const inset = s * 0.035;
  return {
    size: s,
    finish: c.finish,
    depth: DEPTH[c.finish],
    nodus: k,
    middle,
    panel,
    hours,
    curves,
    eight: eightLines(f, panel).map((l) => l.map(move)),
    lettering: [
      ...marks.map((m) => outline(String(m.hour), move(numeralSpot(m, figure)), figure)),
      ...(motto ? [outline(motto, [s / 2, s * MOTTO_AT], s * mottoSize(motto), SPACING)] : []),
    ],
    slot: [at(a, -half), at(b, -half), at(b, half), at(a, half)],
    holes: [
      [inset, inset],
      [s - inset, inset],
      [s - inset, s - inset],
      [inset, s - inset],
    ],
  };
}

/** The plate as it will look, `0 0 1000 1000`. The motto is typed on top of it, in the page. */
export function platePreview(f: Face, c: Config): string {
  const s = sheet(f, { ...c, size: 1000, motto: '' });
  const lines = (list: Vec2[][]) => list.map(line).join('');
  const holes = s.holes.map(([x, y]) => `<circle class="p-hole" cx="${x}" cy="${y}" r="7"/>`);
  return `<g class="p-${c.finish}"><rect class="p-plate" width="1000" height="1000"/>${c.finish === 'painted' ? '' : holes.join('')}<path class="p-hours" d="${lines(s.hours)}"/><path class="p-curves" d="${lines(s.curves)}"/><path class="p-eight" d="${lines(s.eight)}"/><path class="p-text" d="${s.lettering.join('')}"/><path class="p-slot" d="${poly(s.slot)}"/></g>`;
}

/**
 * The same small piece of two plates, one for sun time and one for clock time, `0 0 100 100`. It
 * lies round the figure of eight, the one thing in which they differ.
 */
export function hourPieces(sun: Face, clock: Face, c: Config): [string, string] {
  const plates = [sun, clock].map((f) => sheet(f, { ...c, size: 1000, motto: '' }));
  const eight = plates[1]!.eight.flat();
  const points = eight.length ? eight : plates[1]!.hours.flat();
  const [left, right, top, bottom] = [0, 1].flatMap((i) => {
    const all = points.map((p) => p[i]!);
    return [Math.min(...all), Math.max(...all)];
  }) as [number, number, number, number];
  const side = Math.max(right - left, bottom - top, 80) * 1.12;
  const k = 100 / side;
  const move = ([x, y]: Vec2): Vec2 => [
    (x - (left + right - side) / 2) * k,
    (y - (top + bottom - side) / 2) * k,
  ];
  const draw = (list: Vec2[][]) => list.map((l) => line(l.map(move))).join('');
  return plates.map((s) => path('p-hours', draw(s.hours)) + path('p-eight', draw(s.eight))) as [
    string,
    string,
  ];
}

const layer = (id: string, label: string, attributes: string, content: string) =>
  `  <g id="${id}" inkscape:groupmode="layer" inkscape:label="${label}" ${attributes}>\n${content}\n  </g>`;

const file = (width: number, height: number, title: string, desc: string, layers: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${n(width)}mm" height="${n(height)}mm" viewBox="0 0 ${n(width)} ${n(height)}">
  <title>${escapeXml(title)}</title>
  <desc>${escapeXml(desc)}</desc>
${layers.join('\n')}
</svg>
`;

const HAIR = 'fill="none" stroke-width="0.1"';

export function plateFile(f: Face, c: Config): string {
  const s = sheet(f, c);
  const curve = (points: Vec2[]) => `    <path d="${line(points)}"/>`;
  return file(s.size, s.size, `Sundial for ${placeLine(c)}`, specification(f, c), [
    layer(
      'cut',
      'Cut',
      `${HAIR} stroke="#ff0000"`,
      `    <rect width="${s.size}" height="${s.size}"/>`,
    ),
    layer(
      'engrave',
      'Engrave',
      `${HAIR} stroke="#0000ff"`,
      [
        '    <g id="hour-lines">',
        ...s.hours.map(curve),
        '    </g>\n    <g id="date-curves">',
        ...s.curves.map(curve),
        ...(s.eight.length ? ['    </g>\n    <g id="analemma">', ...s.eight.map(curve)] : []),
        '    </g>\n    <g id="lettering">',
        ...s.lettering.map((d) => `    <path d="${d}"/>`),
        '    </g>',
      ].join('\n'),
    ),
    layer(
      'gnomon-slot',
      'Gnomon slot',
      `${HAIR} stroke="#00a000"`,
      `    <path d="${poly(s.slot)}"/>`,
    ),
    layer(
      'fixing-holes',
      'Fixing holes',
      `${HAIR} stroke="#ff00ff"`,
      s.holes
        .map(([x, y]) => `    <circle cx="${n(x)}" cy="${n(y)}" r="${FIXING_HOLE}"/>`)
        .join('\n'),
    ),
  ]);
}

export interface GnomonShape {
  outline: Vec2[];
  nodus: Vec2;
  width: number;
  height: number;
  angle: number;
  /** Length of the edge that tells the time. */
  edge: number;
}

/** The plate of the gnomon from the side, to scale; the face of the dial is the line y = base. */
export function gnomonShape(f: Face, c: Config): GnomonShape & { base: number } {
  const s = sheet(f, c);
  const k = s.nodus;
  const margin = 10;
  const { profile, angle } = f.plate;
  const [start, end, footB, footA] = profile;
  const flat: Vec2[] = [
    [start[0] * k, start[1] * k],
    [end[0] * k, end[1] * k],
    [footB[0] * k, 0],
    [footB[0] * k, -s.depth],
    [footA[0] * k, -s.depth],
    [footA[0] * k, 0],
  ];
  const left = Math.min(...flat.map((p) => p[0]), 0) - margin;
  const top = Math.max(...flat.map((p) => p[1]), k) + margin;
  const move = ([u, z]: Vec2): Vec2 => [u - left, top - z];
  return {
    outline: flat.map(move),
    nodus: move([0, k]),
    width: Math.max(...flat.map((p) => p[0])) - left + margin,
    height: top + s.depth + margin,
    angle,
    edge: Math.hypot(start[0] - end[0], start[1] - end[1]) * k,
    base: top,
  };
}

export function gnomonFile(f: Face, c: Config): string {
  const g = gnomonShape(f, c);
  return file(
    g.width,
    g.height,
    `Gnomon for ${placeLine(c)}`,
    `Cut one from ${GNOMON_SHEET} mm sheet. The long sloping edge is the style: it stands ${g.angle.toFixed(2)} degrees from the face of the dial. The cross marks the nodus.`,
    [
      layer('cut', 'Cut', `${HAIR} stroke="#ff0000"`, `    <path d="${poly(g.outline)}"/>`),
      layer(
        'marks',
        'Marks',
        `${HAIR} stroke="#0000ff"`,
        `    <path d="M${n(g.nodus[0] - 3)} ${n(g.nodus[1])}h6M${n(g.nodus[0])} ${n(g.nodus[1] - 3)}v6"/>\n    <path stroke-dasharray="2 1" d="M0 ${n(g.base)}H${n(g.width)}"/>`,
      ),
    ],
  );
}

const placeLine = (c: Config) =>
  c.place.id ? `${c.place.name}, ${formatCoordinates(c.place)}` : formatCoordinates(c.place);

/** The whole order as plain text. */
export function specification(f: Face, c: Config): string {
  const s = sheet(f, c);
  const g = gnomonShape(f, c);
  const { lean, azimuth } = c.wall;
  return [
    `Place: ${placeLine(c)}`,
    `Wall: faces ${azimuth} degrees from true north (${compassPoint(azimuth)}), ${lean === 0 ? 'upright' : `leans ${Math.abs(lean)} degrees ${lean > 0 ? 'back' : 'forward'}`}`,
    `Hours: ${c.hours === 'solar' ? 'sun time' : `clock time of ${c.place.zone}, without summer time`}`,
    `Finish: ${FINISH_NAMES[c.finish]}`,
    `Size: ${s.size} x ${s.size} mm`,
    `Gnomon: ${GNOMON_SHEET} mm sheet, sloping edge ${Math.round(g.edge)} mm long, ${g.angle.toFixed(1)} degrees from the face, nodus ${s.nodus.toFixed(1)} mm out`,
    ...(c.motto.trim() ? [`Motto: ${c.motto.trim().toLocaleUpperCase('en')}`] : []),
  ].join('\n');
}
