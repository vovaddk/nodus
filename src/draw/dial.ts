/** The dial as flat shapes in a panel round the origin, y pointing down. */
import { dialCentre, hourLine, hourMarks } from '../core/dial.ts';
import type { Vec2 } from '../core/vec.ts';
import type { Face } from '../core/view.ts';

/** Half the width and half the height of the painted field. */
export type Panel = readonly [width: number, height: number];

/** The fitted circle touches the nearer pair of sides; the rays run on into the corners. */
export const unit = (f: Face, [w, h]: Panel) => Math.min(w, h) / f.frame.r;

/** From units of the nodus distance to the drawing. */
export function toDrawing(f: Face, panel: Panel): (p: Vec2) => Vec2 {
  const k = unit(f, panel);
  return ([x, y]) => [(x - f.frame.x) * k, -(y - f.frame.y) * k];
}

/** The part of a line inside the panel, in pieces. */
export function clipLine(points: readonly Vec2[], [w, h]: Panel): Vec2[][] {
  const out: Vec2[][] = [];
  points.forEach((b, i) => {
    const a = points[i - 1];
    if (!a) return;
    // Liang-Barsky
    let t0 = 0;
    let t1 = 1;
    const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
    for (const [step, room] of [
      [-d[0], a[0] + w],
      [d[0], w - a[0]],
      [-d[1], a[1] + h],
      [d[1], h - a[1]],
    ] as const) {
      if (step === 0) {
        if (room < 0) return;
      } else if (step < 0) t0 = Math.max(t0, room / step);
      else t1 = Math.min(t1, room / step);
    }
    if (t0 >= t1) return;
    const p: Vec2 = [a[0] + d[0] * t0, a[1] + d[1] * t0];
    const q: Vec2 = [a[0] + d[0] * t1, a[1] + d[1] * t1];
    const last = out[out.length - 1];
    if (last && t0 === 0) last.push(q);
    else out.push([p, q]);
  });
  return out;
}

/** The analemma of a clock-time dial; nothing on a dial that shows the sun's own time. */
export const eightLines = (f: Face, panel: Panel): Vec2[][] =>
  (f.eight?.lines ?? []).flatMap((l) => clipLine(l.map(toDrawing(f, panel)), panel));

export interface Numeral {
  hour: number;
  hourAngle: number;
  /** Where the hour line leaves the panel, and the side it leaves through, as a unit vector. */
  exit: Vec2;
  side: Vec2;
}

/** Hours round the edge. Where hour lines crowd, the less important numeral stays away. */
export function numerals(f: Face, panel: Panel, gap: number): Numeral[] {
  const map = toDrawing(f, panel);
  const [w, h] = panel;
  const middle = dialCentre(f.plane);
  const centre = middle && map(middle);
  const all = hourMarks(f.arcs, f.shift).flatMap(({ hour, hourAngle }): Numeral[] => {
    const ends = hourLine(f.plane, hourAngle);
    if (!ends) return [];
    // From the centre of the dial, if there is one: the rays between it and the curves count too.
    const [a, b] = [centre ?? map(ends[0]), map(ends[1])];
    const far = 1e4 / Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), 1e-6);
    const long: Vec2 = [a[0] + (b[0] - a[0]) * far * w, a[1] + (b[1] - a[1]) * far * w];
    const exit = clipLine([a, long], panel)[0]?.[1];
    if (!exit) return [];
    const across = Math.abs(exit[0]) / w > Math.abs(exit[1]) / h;
    return [
      { hour, hourAngle, exit, side: across ? [Math.sign(exit[0]), 0] : [0, Math.sign(exit[1])] },
    ];
  });
  const rank = (hour: number) => (hour === 12 ? 0 : hour % 6 === 0 ? 1 : hour % 3 === 0 ? 2 : 3);
  const kept: Numeral[] = [];
  for (const m of [...all].sort((a, b) => rank(a.hour) - rank(b.hour) || a.hour - b.hour))
    if (kept.every((k) => Math.hypot(k.exit[0] - m.exit[0], k.exit[1] - m.exit[1]) > gap))
      kept.push(m);
  return kept.sort((a, b) => a.hour - b.hour);
}

/** The middle of a numeral that stands just outside the panel. */
export const numeralSpot = ({ exit, side }: Numeral, size: number): Vec2 => [
  exit[0] + side[0] * size * 0.92,
  exit[1] + side[1] * size * 0.72,
];
