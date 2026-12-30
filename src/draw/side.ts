/** The wall from its side: why the angle of the rod is the latitude. In a box of 1000 by 520. */
import { cosd, sind } from '../core/angles.ts';
import type { Vec2 } from '../core/vec.ts';
import { line, n, path } from './svg.ts';

/** The side of the wall that looks at the equator is on the right, in both hemispheres. */
export function sideArt(latitude: number): string {
  const angle = Math.abs(latitude);
  const foot: Vec2 = [330, 210];
  const along = (t: number): Vec2 => [foot[0] + cosd(angle) * t, foot[1] + sind(angle) * t];
  const tip = along(230);
  const r = 92;
  // The angle is measured at the free end, from a level line back towards the wall.
  const arc = `M${n(tip[0] - r)} ${n(tip[1])}A${r} ${r} 0 0 1 ${n(tip[0] - r * cosd(angle))} ${n(tip[1] - r * sind(angle))}`;
  const reach = Math.min(
    foot[0] / Math.max(cosd(angle), 1e-3),
    (foot[1] - 14) / Math.max(sind(angle), 1e-3),
  );
  const star = along(-reach * 0.94);
  return (
    path('side-wall', 'M314 40H330V480H314Z') +
    path(
      'side-line',
      line([
        [120, 480],
        [880, 480],
      ]),
    ) +
    path('side-dash', line([star, foot])) +
    path(
      'side-dash',
      line([
        [tip[0] - 150, tip[1]],
        [tip[0] + 60, tip[1]],
      ]),
    ) +
    path('side-line', arc) +
    path('side-rod', line([foot, tip])) +
    `<circle class="side-star" cx="${n(star[0])}" cy="${n(star[1])}" r="7"/>`
  );
}
