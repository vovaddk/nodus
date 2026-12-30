export const RAD = Math.PI / 180;

export const sind = (deg: number) => Math.sin(deg * RAD);
export const cosd = (deg: number) => Math.cos(deg * RAD);
export const tand = (deg: number) => Math.tan(deg * RAD);
export const asind = (x: number) => Math.asin(clamp(x, -1, 1)) / RAD;
export const acosd = (x: number) => Math.acos(clamp(x, -1, 1)) / RAD;
export const atan2d = (y: number, x: number) => Math.atan2(y, x) / RAD;

export function clamp(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}

/** 0 up to, but not including, 360. */
export function norm360(deg: number): number {
  const r = deg % 360;
  // Adding 360 to a tiny negative number rounds to exactly 360.
  return r < 0 ? (r + 360) % 360 : r;
}

/** Above -180 up to 180. */
export function norm180(deg: number): number {
  const r = norm360(deg);
  return r > 180 ? r - 360 : r;
}
