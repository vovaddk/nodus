/**
 * Parts of the day as arcs of hour angle. Both questions a wall dial asks of the sun, "is it up?"
 * and "is it in front of the wall?", have the form a + b cos H + c sin H > 0, so the answer is an
 * exact arc and needs no sampling.
 */
import { acosd, atan2d } from './angles.ts';

/** Hour angles in degrees; `to` may run past 180 when the arc crosses midnight. */
export interface Arc {
  from: number;
  to: number;
}

export function arcAbove(a: number, b: number, c: number): Arc | null {
  const size = Math.hypot(b, c);
  if (size < 1e-12) return a > 0 ? { from: -180, to: 180 } : null;
  const limit = -a / size;
  if (limit >= 1) return null;
  if (limit <= -1) return { from: -180, to: 180 };
  const middle = atan2d(c, b);
  const half = acosd(limit);
  return { from: middle - half, to: middle + half };
}

/** The common parts of two arcs, in order, each beginning between -180 and 180. */
export function overlap(p: Arc | null, q: Arc | null): Arc[] {
  if (!p || !q) return [];
  if (p.to - p.from >= 360) return [q].map(tidy);
  if (q.to - q.from >= 360) return [p].map(tidy);
  const out: Arc[] = [];
  for (const turn of [-720, -360, 0, 360, 720]) {
    const from = Math.max(p.from, q.from + turn);
    const to = Math.min(p.to, q.to + turn);
    if (to - from > 1e-9) out.push(tidy({ from, to }));
  }
  return out.sort((x, y) => x.from - y.from);
}

function tidy(arc: Arc): Arc {
  if (arc.to - arc.from >= 360) return { from: -180, to: 180 };
  let shift = 0;
  while (arc.from + shift < -180) shift += 360;
  while (arc.from + shift >= 180) shift -= 360;
  return { from: arc.from + shift, to: arc.to + shift };
}

export const arcLength = (arcs: readonly Arc[]) => arcs.reduce((sum, a) => sum + a.to - a.from, 0);

export function inArcs(arcs: readonly Arc[], hourAngle: number): boolean {
  return arcs.some((a) =>
    [-360, 0, 360].some((t) => hourAngle + t >= a.from && hourAngle + t <= a.to),
  );
}
