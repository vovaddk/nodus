/**
 * The browser window as a dial. All rods have the same length; the wall decides how the rod stands
 * on it. Pixels: x to the right, y down, z out of the wall.
 */
import type { Arc } from './arcs.ts';
import { atan2d, clamp } from './angles.ts';
import { dialCentre, facing, hourLine, hourMarks, isLit, type Plane } from './dial.ts';
import { SUN_RADIUS } from './solar.ts';
import { cross, dot, type Vec2, type Vec3 } from './vec.ts';

export interface WindowDial {
  plane: Plane;
  width: number;
  height: number;
  /** Where the rod is fastened, and how far in front of the wall. */
  mount: Vec2;
  mountOut: number;
  /** The point of the wall behind the free end of the rod, and the height of that end over it. */
  foot: Vec2;
  out: number;
  /** Half the thickness of the rod at its two ends. */
  thick: readonly [mount: number, tip: number];
  /** The rod as somebody sees it who stands in front of the wall, and how much nearer its end is. */
  seenTip: Vec2;
  nearer: number;
}

/** Sine of the angle between rod and wall from which on the rod can stand on the wall itself. */
const STEEP = 0.37;
const LENGTH = 0.74;

/** How much shorter the rod looks than it is: seen from the first window, and from its end. */
export const ASIDE = 0.66;
export const FROM_ITS_END = 0.9;

export function windowDial(plane: Plane, width: number, height: number, look = ASIDE): WindowDial {
  // The rod lies along the axis of the Earth and points away from the wall.
  const s = plane.poleOut <= 0 ? -1 : 1;
  const u: Vec3 = [
    s * dot(plane.pole, plane.right),
    -s * dot(plane.pole, plane.up),
    Math.abs(plane.poleOut),
  ];
  const length = LENGTH * Math.min(height, 1.6 * width);
  const size = Math.min(height, 1.3 * width);

  // 1: the dial has its centre at the edge of the window. 0: the rod runs beside the wall, on two
  // feet, in the middle. In between the one glides into the other.
  const stands = clamp(Math.abs(plane.poleOut) / STEEP, 0, 1);
  // A rod that goes down hangs from the top edge, one that goes up stands on the bottom edge. Near
  // the Equator it stands straight out of the wall, and so in the middle.
  const down = clamp(u[1] / 0.25, -1, 1);
  const edge: Vec2 = [width / 2, (height / 2) * (1 - down)];
  const middle: Vec2 = [width / 2 - (u[0] * length) / 2, height / 2 - (u[1] * length) / 2];
  const mix = (a: number, b: number) => a + (b - a) * stands;
  const mount: Vec2 = [mix(middle[0], edge[0]), mix(middle[1], edge[1])];
  const mountOut = 0.26 * length * (1 - stands);
  const foot: Vec2 = [mount[0] + u[0] * length, mount[1] + u[1] * length];
  const out = mountOut + u[2] * length;

  // The eye is at the far end of the window, so the rod comes towards it and looks short. How far
  // away the eye is does not matter for the shadow; it is chosen for a clear picture.
  const eye: Vec2 = [width / 2, (height / 2) * (1 + down * stands)];
  const drop = Math.abs(u[1]) * length;
  const nearer = (stands * look * drop) / Math.max(Math.abs(foot[1] - eye[1]), 0.2 * height);
  const seenTip: Vec2 = [
    foot[0] + (foot[0] - eye[0]) * nearer,
    foot[1] + (foot[1] - eye[1]) * nearer,
  ];
  return {
    plane,
    width,
    height,
    mount,
    mountOut,
    foot,
    out,
    thick: [size * 0.019, size * 0.014],
    seenTip,
    nearer,
  };
}

const toWindow = (d: WindowDial, [x, y]: Vec2): Vec2 => [
  d.foot[0] + x * d.out,
  d.foot[1] - y * d.out,
];

export interface WindowShadow {
  from: Vec2;
  to: Vec2;
  /** Half the width of the full shadow at both ends, and half the width of its soft edge. */
  half: readonly [number, number];
  soft: readonly [number, number];
  /** 0 when the light only grazes the wall, 1 when it falls on it fully. */
  strength: number;
}

/** Null when the sun is down or behind the wall. */
export function windowShadow(d: WindowDial, sun: Vec3): WindowShadow | null {
  const { plane } = d;
  if (!isLit(plane, sun)) return null;
  const slope = facing(plane, sun);
  // Nearly along the wall the shadow leaves the window anyway; keep its numbers small.
  const k = 1 / Math.max(slope, 0.01);
  const shift: Vec2 = [-dot(sun, plane.right) * k, dot(sun, plane.up) * k];
  const across = cross(sun, plane.pole);
  const size = Math.hypot(...across);
  // Sine of the angle between the wall and the plane of the hour: at a flat angle strips widen.
  const lean =
    size < 1e-9 ? 1 : Math.sqrt(Math.max(0, 1 - (dot(across, plane.normal) / size) ** 2));
  const wide = 1 / Math.max(lean, 0.3);
  const spread = Math.tan((SUN_RADIUS * Math.PI) / 180) * k * wide;
  return {
    from: [d.mount[0] + shift[0] * d.mountOut, d.mount[1] + shift[1] * d.mountOut],
    to: [d.foot[0] + shift[0] * d.out, d.foot[1] + shift[1] * d.out],
    half: [d.thick[0] * wide, d.thick[1] * wide],
    soft: [Math.min(spread * d.mountOut, d.thick[0]), Math.min(spread * d.out, d.thick[1])],
    strength: clamp(slope / 0.12, 0, 1),
  };
}

/** The strip between the two ends, wider or narrower by a share of the soft edge. */
export function strip(s: WindowShadow, share: number): Vec2[] {
  const [dx, dy] = [s.to[0] - s.from[0], s.to[1] - s.from[1]];
  const length = Math.max(Math.hypot(dx, dy), 1e-6);
  const [nx, ny] = [-dy / length, dx / length];
  const a = s.half[0] + s.soft[0] * share;
  const b = s.half[1] + s.soft[1] * share;
  // The end of the rod is a disc, so the end of the shadow is soft as well.
  const end = s.soft[1] * share;
  const to: Vec2 = [s.to[0] + (dx / length) * end, s.to[1] + (dy / length) * end];
  return [
    [s.from[0] + nx * a, s.from[1] + ny * a],
    [to[0] + nx * b, to[1] + ny * b],
    [to[0] - nx * b, to[1] - ny * b],
    [s.from[0] - nx * a, s.from[1] - ny * a],
  ];
}

/** The hour angle at which the end of the rod, or the rod itself, throws its shadow on a point. */
export function hourAngleAtPoint(d: WindowDial, [px, py]: Vec2): number {
  const { plane } = d;
  const x = (px - d.foot[0]) / d.out;
  const y = (d.foot[1] - py) / d.out;
  const ray = (axis: Vec3) =>
    dot(plane.normal, axis) - x * dot(plane.right, axis) - y * dot(plane.up, axis);
  return atan2d(ray(plane.west), ray(plane.meridian));
}

/** Where a ray leaves a rectangle that lies `inset` inside the window; null if it misses it. */
export function leaves(
  d: Pick<WindowDial, 'width' | 'height'>,
  [x, y]: Vec2,
  [dx, dy]: Vec2,
  inset: number,
): Vec2 | null {
  let from = 0;
  let to = Infinity;
  for (const [p, v, low, high] of [
    [x, dx, inset, d.width - inset],
    [y, dy, inset, d.height - inset],
  ] as const) {
    if (Math.abs(v) < 1e-9) {
      if (p < low || p > high) return null;
      continue;
    }
    const [a, b] = [(low - p) / v, (high - p) / v];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return from < to && Number.isFinite(to) ? [x + dx * to, y + dy * to] : null;
}

export interface WindowHour {
  hour: number;
  hourAngle: number;
  /** The middle of the numeral. */
  at: Vec2;
  tick: readonly [Vec2, Vec2];
}

export interface Rim {
  /** Distances from the edge of the window: middle of the numerals, outer and inner end of a tick. */
  numeral: number;
  outer: number;
  inner: number;
  /** The least distance between two numerals. */
  gap: number;
}

/** A line that runs nearly along the edge would otherwise cross half of the window. */
function shortened(from: Vec2, to: Vec2, most: number): Vec2 {
  const share = Math.min(1, most / Math.hypot(to[0] - from[0], to[1] - from[1]));
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

/** Hour lines where they leave the window. In a crowd the less important hours stay away. */
export function windowHours(d: WindowDial, arcs: readonly Arc[], rim: Rim): WindowHour[] {
  const centre = dialCentre(d.plane);
  const all = hourMarks(arcs).flatMap(({ hour, hourAngle }): WindowHour[] => {
    const ends = hourLine(d.plane, hourAngle);
    if (!ends) return [];
    const [a, b] = [toWindow(d, ends[0]), toWindow(d, ends[1])];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < 1e-9) return [];
    const dir: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const far = 1e5;
    const c = centre && toWindow(d, centre);
    const near = c && Math.hypot(c[0] - a[0], c[1] - a[1]) < far;
    const start: Vec2 = near ? c : [a[0] - dir[0] * far, a[1] - dir[1] * far];
    const at = leaves(d, start, dir, rim.numeral);
    if (!at) return [];
    const back = (by: number): Vec2 => [at[0] - dir[0] * by, at[1] - dir[1] * by];
    const outer = leaves(d, start, dir, rim.outer);
    const inner = leaves(d, start, dir, rim.inner);
    return [
      {
        hour,
        hourAngle,
        at,
        tick:
          outer && inner
            ? [outer, shortened(outer, inner, 1.6 * (rim.inner - rim.outer))]
            : [back(rim.outer - rim.numeral), back(rim.inner - rim.numeral)],
      },
    ];
  });
  const rank = (hour: number) => (hour === 12 ? 0 : hour % 6 === 0 ? 1 : hour % 3 === 0 ? 2 : 3);
  const kept: WindowHour[] = [];
  for (const m of [...all].sort((a, b) => rank(a.hour) - rank(b.hour) || a.hour - b.hour))
    if (kept.every((k) => Math.hypot(k.at[0] - m.at[0], k.at[1] - m.at[1]) > rim.gap)) kept.push(m);
  return kept.sort((a, b) => a.hour - b.hour);
}

/** Outline of the rod as it is seen from the front: wider where it is nearer to the eye. */
export function rodOutline(d: WindowDial): Vec2[] {
  const [dx, dy] = [d.seenTip[0] - d.mount[0], d.seenTip[1] - d.mount[1]];
  const length = Math.hypot(dx, dy);
  const [nx, ny] = length < 1e-6 ? [1, 0] : [-dy / length, dx / length];
  const a = d.thick[0];
  const b = d.thick[1] * (1 + d.nearer);
  return [
    [d.mount[0] + nx * a, d.mount[1] + ny * a],
    [d.seenTip[0] + nx * b, d.seenTip[1] + ny * b],
    [d.seenTip[0] - nx * b, d.seenTip[1] - ny * b],
    [d.mount[0] - nx * a, d.mount[1] - ny * a],
  ];
}

/** A wall towards the equator, the usual place for a dial. */
export const sunnySide = (latitude: number) => (latitude < 0 ? 0 : 180);
