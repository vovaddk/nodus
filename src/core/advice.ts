/** Answers for the owner of a wall that need the geometry. */
import { atan2d, cosd, norm180, sind } from './angles.ts';
import { litArcs, sunVector, type Plane } from './dial.ts';
import { dot, type Vec3 } from './vec.ts';

/**
 * Minutes by which a finished dial misreads when it hangs on a wall that faces `error` degrees
 * farther clockwise than it was made for. For the dial, that is the same as a sun that has moved
 * the other way round the vertical.
 */
export function misreading(plane: Plane, declination: number, hourAngle: number, error: number) {
  const s = sunVector(plane, declination, hourAngle);
  // A turn of the sun by -error in azimuth.
  const turned: Vec3 = [
    s[0] * cosd(error) - s[1] * sind(error),
    s[0] * sind(error) + s[1] * cosd(error),
    s[2],
  ];
  const seen = atan2d(dot(turned, plane.west), dot(turned, plane.meridian));
  return norm180(seen - hourAngle) * 4;
}

/** The largest misreading, without its sign, while the sun is on the wall that day. */
export function worstMisreading(plane: Plane, declination: number, error: number): number {
  let worst = 0;
  for (const arc of litArcs(plane, declination))
    for (let h = arc.from; h <= arc.to; h += 2.5)
      worst = Math.max(worst, Math.abs(misreading(plane, declination, h, error)));
  return worst;
}
