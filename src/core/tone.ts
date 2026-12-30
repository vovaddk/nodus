/** The one tone of the wall: apricot by day, navy by night, and the ink the other way round. */
import { clamp } from './angles.ts';

export type Rgb = readonly [number, number, number];

export interface Tone {
  wall: Rgb;
  ink: Rgb;
  /** What the shadow leaves of the light, for each colour; multiplied with whatever it falls on. */
  shade: Rgb;
  night: boolean;
}

const NAVY: Rgb = [28, 31, 78];
const APRICOT: Rgb = [255, 217, 175];
/** Turns the apricot wall into the shadow tone of the design, #e0915c. */
const SHADE: Rgb = [0.878, 0.668, 0.526];

/** Below this height of the sun the page changes to night. Civil twilight ends here. */
export const NIGHT = -6;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** OKLCH to sRGB, 0 to 255. https://bottosson.github.io/posts/oklab/ */
function oklch(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const encode = (x: number) => {
    const y = clamp(x, 0, 1);
    return Math.round(255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055));
  };
  return [
    encode(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    encode(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    encode(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ];
}

/**
 * @param altitude height of the sun in degrees
 * @param light 1 with the sun full on the wall, 0 with the wall in its own shade
 * @param afternoon the evening is a little redder than the morning, because the air is dustier
 */
export function wallTone(altitude: number, light: number, afternoon: boolean): Tone {
  if (altitude < NIGHT) {
    const deep = clamp((NIGHT - altitude) / 8, 0, 1);
    return {
      wall: oklch(mix(0.33, 0.265, deep), mix(0.055, 0.07, deep), 277),
      ink: APRICOT,
      shade: [1, 1, 1],
      night: true,
    };
  }
  const height = Math.sqrt(clamp(altitude / 28, 0, 1));
  const dusk = clamp(-altitude / 6, 0, 1);
  const low = afternoon ? 56 : 66;
  return {
    wall: oklch(
      mix(mix(0.85, 0.915, height), 0.7, dusk) - 0.06 * (1 - light) * (1 - dusk),
      mix(mix(0.088, 0.068, height), 0.05, dusk) - 0.01 * (1 - light),
      mix(low, 73, height),
    ),
    ink: NAVY,
    shade: [mix(1, SHADE[0], light), mix(1, SHADE[1], light), mix(1, SHADE[2], light)],
    night: false,
  };
}

export const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;
export const cssShare = (c: Rgb) => css([c[0] * 255, c[1] * 255, c[2] * 255]);
