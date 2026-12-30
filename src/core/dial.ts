/**
 * A sundial on any flat wall, worked out with vectors instead of the textbook's special cases.
 *
 * World axes: east, north, up. On the wall: x to the right and y up for somebody who looks at it,
 * z out of the wall. The nodus is one unit in front of the wall, straight above the origin, so
 * every length here is a multiple of that distance.
 */
import { arcAbove, overlap, type Arc } from './arcs.ts';
import { asind, clamp, cosd, sind, tand } from './angles.ts';
import { OBLIQUITY } from './solar.ts';
import { clipSegment, cross, dot, type Circle, type Vec2, type Vec3 } from './vec.ts';

export interface Wall {
  /** The compass direction the wall faces: 180 looks south. */
  azimuth: number;
  /** Degrees the wall leans back from vertical; negative leans forward over you. */
  lean: number;
}

export const MAX_LEAN = 30;
export const MAX_LATITUDE = 89;

/** The smallest sine of the angle between ray and wall that is still drawn. */
export const GRAZING = 0.02;

export interface Plane {
  latitude: number;
  wall: Wall;
  /** Out of the wall, to the right along it, and up along it. */
  normal: Vec3;
  right: Vec3;
  up: Vec3;
  /** Towards the north pole of the sky, the point on the equator due south, and west. */
  pole: Vec3;
  meridian: Vec3;
  west: Vec3;
  /** Sine of the angle between the earth's axis and the wall, with a sign. */
  poleOut: number;
}

export function wallPlane(latitude: number, wall: Wall): Plane {
  const { azimuth, lean } = wall;
  const normal: Vec3 = [sind(azimuth) * cosd(lean), cosd(azimuth) * cosd(lean), sind(lean)];
  const right: Vec3 = [-cosd(azimuth), sind(azimuth), 0];
  const pole: Vec3 = [0, cosd(latitude), sind(latitude)];
  return {
    latitude,
    wall,
    normal,
    right,
    up: cross(normal, right),
    pole,
    meridian: [0, -sind(latitude), cosd(latitude)],
    west: [-1, 0, 0],
    poleOut: dot(pole, normal),
  };
}

/** Unit vector to the sun for a declination and an hour angle, in degrees. */
export function sunVector(plane: Plane, declination: number, hourAngle: number): Vec3 {
  const { pole, meridian, west } = plane;
  const p = sind(declination);
  const m = cosd(declination) * cosd(hourAngle);
  const w = cosd(declination) * sind(hourAngle);
  return [
    p * pole[0] + m * meridian[0] + w * west[0],
    p * pole[1] + m * meridian[1] + w * west[1],
    p * pole[2] + m * meridian[2] + w * west[2],
  ];
}

/** Sine of the angle between the ray and the wall; positive when the sun is in front of it. */
export const facing = (plane: Plane, sun: Vec3) => dot(sun, plane.normal);

export const isLit = (plane: Plane, sun: Vec3) => sun[2] > 0 && facing(plane, sun) > 0;

/** Shadow of a point that stands at `foot` on the wall, `height` in front of it. */
export function shadowOf(plane: Plane, sun: Vec3, foot: Vec2 = [0, 0], height = 1): Vec2 {
  const k = height / Math.max(facing(plane, sun), 1e-3);
  return [foot[0] - dot(sun, plane.right) * k, foot[1] - dot(sun, plane.up) * k];
}

/** Hour angles at which the sun is up and shines on the wall, for one declination. */
export function litArcs(plane: Plane, declination: number): Arc[] {
  const { latitude, normal, meridian, west, poleOut } = plane;
  const s = sind(declination);
  const c = cosd(declination);
  return overlap(
    arcAbove(sind(latitude) * s, cosd(latitude) * c, 0),
    arcAbove(poleOut * s, dot(meridian, normal) * c, dot(west, normal) * c),
  );
}

/** Hour angles at which the wall gets sun on at least one day of the year. */
export function yearArcs(plane: Plane): Arc[] {
  const all: Arc[] = [];
  for (let i = -24; i <= 24; i++) all.push(...litArcs(plane, (i / 24) * OBLIQUITY));
  return union(all);
}

function union(arcs: Arc[]): Arc[] {
  // Cut at 180 so that every piece lies in one turn, merge, and join the ends again.
  const flat = arcs
    .flatMap((a) =>
      a.to > 180
        ? [
            { from: a.from, to: 180 },
            { from: -180, to: a.to - 360 },
          ]
        : [{ ...a }],
    )
    .sort((a, b) => a.from - b.from);
  const out: Arc[] = [];
  for (const a of flat) {
    const last = out[out.length - 1];
    if (last && a.from <= last.to + 1e-6) last.to = Math.max(last.to, a.to);
    else out.push(a);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (first && last && first !== last && first.from <= -180 + 1e-6 && last.to >= 180 - 1e-6) {
    out.shift();
    last.to = first.to + 360;
  }
  return out;
}

export interface HourMark {
  /** 0 to 23, on a solar or a standard clock. */
  hour: number;
  hourAngle: number;
}

/**
 * Hour angles of the full hours. With `clockShift` the marks show standard clock time for a mean
 * sun: the shift is the place's distance in degrees from the middle of its time zone.
 */
export function hourMarks(arcs: readonly Arc[], clockShift = 0): HourMark[] {
  const marks: HourMark[] = [];
  for (const arc of arcs) {
    const first = Math.ceil((arc.from - clockShift) / 15 - 1e-9);
    for (let i = first; i * 15 + clockShift <= arc.to + 1e-9; i++) {
      marks.push({ hour: (((i + 12) % 24) + 24) % 24, hourAngle: i * 15 + clockShift });
    }
  }
  return marks.filter((m, i) => marks.findIndex((o) => o.hour === m.hour) === i);
}

/** Where the style, continued, meets the wall. Null if it runs along the wall. */
export function dialCentre(plane: Plane): Vec2 | null {
  const { poleOut, pole, right, up } = plane;
  if (Math.abs(poleOut) < 1e-3) return null;
  return [-dot(pole, right) / poleOut, -dot(pole, up) / poleOut];
}

/** The angle between the style and the wall, in degrees. */
export const styleHeight = (plane: Plane) => asind(Math.abs(plane.poleOut));

/** The path of the nodus' shadow over one day, in pieces where the wall is lit. */
export function dateCurve(plane: Plane, declination: number, step = 2.5): Vec2[][] {
  return litArcs(plane, declination).flatMap((arc) => {
    const count = Math.max(2, Math.ceil((arc.to - arc.from) / step));
    const line: Vec2[] = [];
    for (let i = 0; i <= count; i++) {
      const sun = sunVector(plane, declination, arc.from + ((arc.to - arc.from) * i) / count);
      if (facing(plane, sun) >= GRAZING) line.push(shadowOf(plane, sun));
    }
    return line.length > 1 ? [line] : [];
  });
}

/**
 * Two points on an hour line, from the centre outwards. All shadows at one hour angle fall on one
 * straight line, because they lie in one plane with the style.
 */
export function hourLine(plane: Plane, hourAngle: number): [Vec2, Vec2] | null {
  const outwards = plane.poleOut <= 0 ? 1 : -1;
  const lit: Vec3[] = [];
  for (let i = -24; i <= 24; i++) {
    const sun = sunVector(plane, ((outwards * i) / 24) * OBLIQUITY, hourAngle);
    if (facing(plane, sun) > GRAZING) lit.push(sun);
  }
  const a = lit[0];
  const b = lit[lit.length - 1];
  return a && b && a !== b ? [shadowOf(plane, a), shadowOf(plane, b)] : null;
}

/** How far from the foot of the nodus the drawing still tries to include the date curves. */
const REACH = 2.35;

/**
 * The circle, in units of the nodus distance, that holds the useful part of the dial.
 *
 * It must glide while the wall turns. The smallest enclosing circle does not: with two far points
 * nearly opposite each other its centre leaps. The middle of the bounding box moves no faster than
 * the points do. Points out of reach count less the farther they are, so that a curve or the
 * centre of the dial can come in from infinity, or leave through it, without a jolt.
 */
export function fitCircle(plane: Plane): Circle {
  const points: Vec2[] = [[0, 0]];
  const reach: Circle = { x: 0, y: 0, r: REACH };
  const add = (p: Vec2) => {
    const k = Math.min(1, (REACH / Math.max(Math.hypot(p[0], p[1]), 1e-9)) ** 2);
    points.push([p[0] * k, p[1] * k]);
  };
  for (const declination of [-OBLIQUITY, 0, OBLIQUITY])
    for (const line of dateCurve(plane, declination))
      line.forEach((p, i) => {
        add(p);
        const before = line[i - 1];
        if (before) clipSegment(before, p, reach)?.forEach(add);
      });
  const centre = dialCentre(plane);
  if (centre) add(centre);

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const r = Math.max(...points.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  // Close to the equator a wall that looks at the sun needs little room; keep numerals apart.
  return { x, y, r: Math.max(r, 1.2) };
}

export interface Gnomon {
  /** Unit vector on the wall from the foot of the nodus towards the centre of the dial. */
  along: Vec2;
  /**
   * Side view of the plate as [distance along the substyle, height above the wall]. The first two
   * points are the style, the edge that tells the time; the last two stand on the wall.
   */
  profile: [Vec2, Vec2, Vec2, Vec2];
  /** Angle between style and wall in degrees. */
  angle: number;
  /** The style reaches the wall at the centre of the dial. */
  reachesCentre: boolean;
}

const LONGEST_STYLE = 2.2;
/** Below this angle the plate stretches to both sides of the nodus. */
const FLAT_ANGLE = 14;

export function gnomon(plane: Plane): Gnomon {
  const angle = styleHeight(plane);
  const towards = plane.poleOut <= 0 ? 1 : -1;
  const x = dot(plane.pole, plane.right) * towards;
  const y = dot(plane.pole, plane.up) * towards;
  const size = Math.hypot(x, y);
  // With the style at right angles to the wall every direction will do.
  const along: Vec2 = size > 1e-6 ? [x / size, y / size] : [0, 1];

  const slope = tand(angle);
  const flat = clamp(1 - angle / FLAT_ANGLE, 0, 1);
  const longest = LONGEST_STYLE * (1 - 0.35 * flat);
  const toCentre = slope > 1e-6 ? 1 / slope : Infinity;
  const start = Math.min(toCentre, longest);
  const end = -0.65 * LONGEST_STYLE * flat;
  const startHeight = Math.max(0, 1 - start * slope);
  const length = start - end;
  const footA = start - startHeight * 0.35 * length;
  // A steep style near the equator still needs a base that is wide enough to stand on.
  const footB = Math.min(end + 0.45 * length, footA - 0.3);
  return {
    along,
    profile: [
      [start, startHeight],
      [end, 1 - end * slope],
      [footB, 0],
      [footA, 0],
    ],
    angle,
    reachesCentre: startHeight < 1e-9,
  };
}
