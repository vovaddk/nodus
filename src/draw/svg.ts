import type { Vec2 } from '../core/vec.ts';

/** Two decimals are enough on screen; -0 would only make the output longer. */
export const n = (x: number) => String(Math.round(x * 100) / 100 || 0);

export const poly = (points: readonly Vec2[]) =>
  points.length ? `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z` : '';

export const line = (points: readonly Vec2[]) =>
  points.length ? `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}` : '';

export const path = (cls: string, d: string) => (d ? `<path class="${cls}" d="${d}"/>` : '');

export const escapeXml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
