/**
 * What the wall sees: the horizon from end to end, and over it the way of the sun in June, at the
 * equinoxes and in December, thick where the sun touches the wall. In a box of 1000 by 300.
 */
import { arcAbove } from '../core/arcs.ts';
import { cosd, norm360, sind } from '../core/angles.ts';
import { litArcs } from '../core/dial.ts';
import { altAz, OBLIQUITY } from '../core/solar.ts';
import type { Vec2 } from '../core/vec.ts';
import type { View } from '../core/view.ts';
import { line, n, path } from './svg.ts';

const SKY = { w: 1000, h: 300 };
const DAYS = [
  { declination: OBLIQUITY, name: 'June' },
  { declination: 0, name: 'March' },
  { declination: -OBLIQUITY, name: 'December' },
];

/** The direction at both ends of the horizon, so that the sun of noon stands in the middle. */
export const skyStart = (latitude: number) => (latitude < 0 ? 180 : 0);

/** Where a direction stands on the horizon, from 0 to 360. */
export const alongSky = (azimuth: number, latitude: number) =>
  norm360(azimuth - skyStart(latitude));

function way(latitude: number, declination: number, from: number, to: number): string {
  const pieces: Vec2[][] = [[]];
  const steps = Math.max(2, Math.ceil((to - from) / 1.5));
  let last: Vec2 | null = null;
  for (let i = 0; i <= steps; i++) {
    const { altitude, azimuth } = altAz(latitude, declination, from + ((to - from) * i) / steps);
    const p: Vec2 = [
      (alongSky(azimuth, latitude) / 360) * SKY.w,
      SKY.h * (1 - Math.max(0, altitude) / 90),
    ];
    // Over the end of the horizon the line goes on at the other end.
    if (last && Math.abs(p[0] - last[0]) > SKY.w * 0.6) pieces.push([]);
    pieces[pieces.length - 1]!.push(p);
    last = p;
  }
  return pieces
    .filter((piece) => piece.length > 1)
    .map(line)
    .join('');
}

export function skyArt({ plane }: Pick<View, 'plane'>): string {
  const { latitude } = plane;
  const up = DAYS.map(({ declination: d }) => {
    const day = arcAbove(sind(latitude) * sind(d), cosd(latitude) * cosd(d), 0);
    return day ? way(latitude, d, day.from, day.to) : '';
  });
  const lit = DAYS.flatMap(({ declination: d }) =>
    litArcs(plane, d).map((a) => way(latitude, d, a.from, a.to)),
  );
  return path('sky-way', up.join('')) + path('sky-lit', lit.join(''));
}

/** Names of the days over the highest point of each way. HTML, because the drawing is stretched. */
export function skyNames({ plane }: Pick<View, 'plane'>): string {
  const { latitude } = plane;
  return DAYS.map(({ declination: d, name }) => {
    const altitude = 90 - Math.abs(latitude - d);
    if (altitude <= 0) return '';
    const x = alongSky(d <= latitude ? 180 : 0, latitude) / 360;
    return `<span style="left:${n(Math.min(0.95, Math.max(0.05, x)) * 100)}%;bottom:${n(altitude / 0.9)}%">${name}</span>`;
  }).join('');
}

const POINTS = ['north', 'east', 'south', 'west'];

export const skyPoints = (latitude: number) =>
  [0, 90, 180, 270, 360]
    .map((d) => `<span>${POINTS[((d + skyStart(latitude)) / 90) % 4]!}</span>`)
    .join('');
