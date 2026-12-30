export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** The part of a segment inside the circle. */
export function clipSegment(a: Vec2, b: Vec2, c: Circle): [Vec2, Vec2] | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const fx = a[0] - c.x;
  const fy = a[1] - c.y;
  const A = dx * dx + dy * dy;
  if (A < 1e-18) return null;
  const B = 2 * (fx * dx + fy * dy);
  const D = B * B - 4 * A * (fx * fx + fy * fy - c.r * c.r);
  if (D <= 0) return null;
  const t0 = Math.max(0, (-B - Math.sqrt(D)) / (2 * A));
  const t1 = Math.min(1, (-B + Math.sqrt(D)) / (2 * A));
  if (t1 - t0 < 1e-9) return null;
  return [
    [a[0] + dx * t0, a[1] + dy * t0],
    [a[0] + dx * t1, a[1] + dy * t1],
  ];
}
