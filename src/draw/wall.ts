/** The dial on the wall of the page: ticks, shadow and rod as SVG shapes. */
import { litArcs, sunVector, type Plane } from '../core/dial.ts';
import { inArcs } from '../core/arcs.ts';
import { cssShare, type Rgb } from '../core/tone.ts';
import type { Vec2 } from '../core/vec.ts';
import {
  leaves,
  rodOutline,
  strip,
  windowShadow,
  type WindowDial,
  type WindowHour,
  type WindowShadow,
} from '../core/window.ts';
import { line, n, path, poly } from './svg.ts';

export interface DayHour extends WindowHour {
  /** The sun reaches the wall at this hour on the day that is shown. */
  lit: boolean;
}

/** Nothing at all on a day without sun: a dial that cannot work is an empty wall. */
export function hoursOfDay(
  hours: readonly WindowHour[],
  plane: Plane,
  declination: number,
): DayHour[] {
  const arcs = litArcs(plane, declination);
  if (!arcs.length) return [];
  return hours.map((h) => ({ ...h, lit: inArcs(arcs, h.hourAngle) }));
}

export const ticksArt = (hours: readonly DayHour[]): string =>
  path(
    'tick',
    hours
      .filter((h) => h.lit)
      .map((h) => line(h.tick))
      .join(''),
  ) +
  path(
    'tick thin',
    hours
      .filter((h) => !h.lit)
      .map((h) => line(h.tick))
      .join(''),
  );

const STEPS = [1, 0.6, 0.2, -0.2, -0.6, -1];

/** From the faint outer edge, where a slice of the sun is hidden, to the full shadow inside. */
export function shadowArt(s: WindowShadow, shade: Rgb): string {
  return STEPS.map((share, i) => {
    const part = (i + 1) / STEPS.length;
    const c: Rgb = [
      1 - (1 - shade[0]) * part,
      1 - (1 - shade[1]) * part,
      1 - (1 - shade[2]) * part,
    ];
    return `<path fill="${cssShare(c)}" d="${poly(strip(s, share))}"/>`;
  }).join('');
}

export const shadowOutline = (s: WindowShadow) => poly(strip(s, 0));

/** The part of the shadow that a finger can take hold of. */
export function shadowGrip(s: WindowShadow, least: number): string {
  const half = (h: number) => Math.max(h, least);
  return poly(strip({ ...s, half: [half(s.half[0]), half(s.half[1])], soft: [0, 0] }, 0));
}

export function rodArt(d: WindowDial): string {
  const [a, b, c, e] = rodOutline(d);
  const middle = (p: Vec2, q: Vec2): Vec2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  return (
    path('rod', poly([a!, b!, c!, e!])) +
    path('rod-side', poly([middle(a!, e!), middle(b!, c!), c!, e!]))
  );
}

export interface Tag {
  x: number;
  y: number;
  /** Degrees, never upside down. */
  turn: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const inside = ([x, y]: Vec2, b: Box) => x > b.left && x < b.right && y > b.top && y < b.bottom;

/** The numerals and the ticks with a little room round them. */
export function markBoxes(hours: readonly WindowHour[], figure: number, room: number): Box[] {
  return hours.flatMap(({ at: [x, y], tick: [p, q] }) => [
    { left: x - figure, top: y - figure, right: x + figure, bottom: y + figure },
    {
      left: Math.min(p[0], q[0]) - room,
      top: Math.min(p[1], q[1]) - room,
      right: Math.max(p[0], q[0]) + room,
      bottom: Math.max(p[1], q[1]) + room,
    },
  ]);
}

/** The rod as a row of boxes, with a little room round them. */
export function rodBoxes(d: WindowDial, room: number): Box[] {
  const half = Math.max(...d.thick) * (1 + d.nearer) + room;
  return Array.from({ length: 25 }, (_, i) => {
    const x = d.mount[0] + ((d.seenTip[0] - d.mount[0]) * i) / 24;
    const y = d.mount[1] + ((d.seenTip[1] - d.mount[1]) * i) / 24;
    return { left: x - half, top: y - half, right: x + half, bottom: y + half };
  });
}

/**
 * How far words have to move so that the rod does not hide them: first up or down, then sideways.
 * Null when there is no room for them beside it.
 */
export function clearOfRod(d: WindowDial, words: Box, margin: number): Vec2 | null {
  const rod = rodBoxes(d, 8);
  const [w, h] = [words.right - words.left, words.bottom - words.top];
  const steps = [0];
  for (let i = 1; i <= 20; i++) steps.push(-i / 25, i / 25);
  for (const across of steps)
    for (const down of steps) {
      const [left, top] = [words.left + across * d.width, words.top + down * d.height];
      const fits =
        (across === 0 || (left >= margin && left + w <= d.width - margin)) &&
        (down === 0 || (top >= margin && top + h <= d.height - margin));
      const free = rod.every(
        (b) => b.right < left || b.left > left + w || b.bottom < top || b.top > top + h,
      );
      if (fits && free) return [across * d.width, down * d.height];
    }
  return null;
}

/**
 * 1 for a rod at the edge of the window, less for one that stands in the middle, where the writing
 * passes behind it.
 */
export function rodPresence(d: WindowDial): number {
  const depth = Math.max(
    ...[0, 0.25, 0.5, 0.75, 1].map((t) => {
      const x = d.mount[0] + (d.seenTip[0] - d.mount[0]) * t;
      const y = d.mount[1] + (d.seenTip[1] - d.mount[1]) * t;
      return Math.min(x, y, d.width - x, d.height - y);
    }),
  );
  const share = depth / Math.min(d.width, d.height);
  return 1 - 0.84 * Math.min(1, Math.max(0, (share - 0.16) / 0.14));
}

/** Along the shadow, in the order in which the places are tried. */
const PLACES = [0.62, 0.7, 0.78, 0.86, 0.54, 0.46, 0.38, 0.3, 0.22];

/**
 * Where words can stand beside the shadow, along it. `length` is the length of the words, `taken`
 * is what they must not touch.
 */
export function besideShadow(
  d: WindowDial,
  s: WindowShadow,
  inset: number,
  gap: number,
  length: number,
  taken: readonly Box[],
): Tag | null {
  const [dx, dy] = [s.to[0] - s.from[0], s.to[1] - s.from[1]];
  const whole = Math.hypot(dx, dy);
  if (whole < 1) return null;
  const dir: Vec2 = [dx / whole, dy / whole];
  // The rod can stand on the very edge, so begin a little way down the shadow.
  const start: Vec2 = [s.from[0] + dir[0] * inset * 1.2, s.from[1] + dir[1] * inset * 1.2];
  const out = leaves(d, start, dir, inset);
  if (!out) return null;
  const seen = Math.min(whole, inset * 1.2 + Math.hypot(out[0] - start[0], out[1] - start[1]));
  let turn = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (turn > 90) turn -= 180;
  if (turn < -90) turn += 180;
  const outer = dir[0] >= 0 ? -1 : 1;
  for (const side of [outer, -outer])
    for (const share of PLACES) {
      const half = Math.max(...s.half) + s.soft[1] + gap;
      const point = (t: number): Vec2 => [
        s.from[0] + dir[0] * t - dir[1] * half * side,
        s.from[1] + dir[1] * t + dir[0] * half * side,
      ];
      const at = seen * share;
      const ends = [-0.5, -0.25, 0, 0.25, 0.5].map((k) => point(at + k * length));
      const window = { left: gap, top: gap, right: d.width - gap, bottom: d.height - gap };
      if (!ends.every((e) => inside(e, window) && !taken.some((b) => inside(e, b)))) continue;
      const [x, y] = point(at);
      return { x, y, turn };
    }
  return null;
}

/** The way that the end of the shadow will go on a day: a dot for ten minutes, a big one for an hour. */
export function wayOfTheTip(d: WindowDial, declination: number, taken: Box | null): string {
  let dots = '';
  for (const { from, to } of litArcs(d.plane, declination))
    for (let i = Math.ceil(from / 2.5); i * 2.5 <= to; i++) {
      const s = windowShadow(d, sunVector(d.plane, declination, i * 2.5));
      if (!s) continue;
      const [x, y] = s.to;
      if (x < 0 || y < 0 || x > d.width || y > d.height || (taken && inside([x, y], taken)))
        continue;
      dots += `<circle cx="${n(x)}" cy="${n(y)}" r="${i % 6 === 0 ? 3.2 : 1.3}"/>`;
    }
  return dots;
}

/** Numerals as links; places in percent, so that they also fit before the script knows the size. */
export const numeralLinks = (
  hours: readonly DayHour[],
  d: Pick<WindowDial, 'width' | 'height'>,
  name: (h: DayHour) => { href: string; label: string },
): string =>
  hours
    .map((h) => {
      const { href, label } = name(h);
      return `<li style="left:${n((h.at[0] / d.width) * 100)}%;top:${n((h.at[1] / d.height) * 100)}%"><a${h.lit ? '' : ' class="thin"'} href="${href}" data-hour="${h.hour}" aria-label="${label}">${h.hour}</a></li>`;
    })
    .join('');
