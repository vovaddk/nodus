/**
 * Sun position after Jean Meeus, "Astronomical Algorithms", chapters 25 and 28 (low accuracy
 * method, about 0.01 degrees), with the coefficients that the NOAA Solar Calculator uses:
 * https://gml.noaa.gov/grad/solcalc/calcdetails.html
 *
 * Longitudes are positive to the east, azimuths run clockwise from true north.
 */
import { acosd, asind, atan2d, clamp, cosd, norm180, norm360, sind, tand } from './angles.ts';

export interface SunDay {
  /** Declination in degrees, positive north of the equator. */
  declination: number;
  /** Apparent minus mean solar time, in minutes. Positive: the sundial is ahead of the clock. */
  equationOfTime: number;
}

export interface SunPosition extends SunDay {
  /** Degrees west of the meridian: negative in the morning, positive in the afternoon. */
  hourAngle: number;
  /** Height of the centre of the sun without refraction, in degrees. */
  altitude: number;
  azimuth: number;
}

export type RiseSet =
  | { kind: 'normal'; rise: number; set: number; noon: number }
  | { kind: 'polar-day'; noon: number }
  | { kind: 'polar-night'; noon: number };

const DAY_MS = 86_400_000;
/** NOAA's zenith for rise and set: 34 minutes of refraction plus the radius of the sun. */
const RISE_ZENITH = 90.833;

/** Julian centuries since J2000.0. The difference between UT and TT (about 70 s) is ignored. */
function julianCentury(utcMs: number): number {
  return (utcMs / DAY_MS + 2440587.5 - 2451545) / 36525;
}

export function sunDay(utcMs: number): SunDay {
  const t = julianCentury(utcMs);
  const meanLongitude = norm360(280.46646 + t * (36000.76983 + t * 0.0003032));
  const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const centre =
    sind(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    sind(2 * anomaly) * (0.019993 - 0.000101 * t) +
    sind(3 * anomaly) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparentLongitude = meanLongitude + centre - 0.00569 - 0.00478 * sind(omega);
  const obliquity =
    23 +
    (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 +
    0.00256 * cosd(omega);

  // Meeus 28.1 instead of NOAA's short series (Smart's): the series is up to 3 seconds off.
  const rightAscension = atan2d(cosd(obliquity) * sind(apparentLongitude), cosd(apparentLongitude));
  const equation = norm180(
    meanLongitude - 0.0057183 - rightAscension - 0.00478 * sind(omega) * cosd(obliquity),
  );

  return {
    declination: asind(sind(obliquity) * sind(apparentLongitude)),
    equationOfTime: equation * 4,
  };
}

/** Greatest declination the sun reaches in our time, in degrees. */
export const OBLIQUITY = 23.44;

/** Half the width of the sun on the sky in degrees, on average (Meeus, chapter 55: 959.63"). */
export const SUN_RADIUS = 959.63 / 3600;

export function hourAngleAt(utcMs: number, longitude: number, equationOfTime: number): number {
  const utcMinutes = (((utcMs % DAY_MS) + DAY_MS) % DAY_MS) / 60_000;
  const solarMinutes = utcMinutes + equationOfTime + 4 * longitude;
  return norm180(solarMinutes / 4 - 180);
}

export function altAz(latitude: number, declination: number, hourAngle: number) {
  const up =
    sind(latitude) * sind(declination) + cosd(latitude) * cosd(declination) * cosd(hourAngle);
  const north =
    cosd(latitude) * sind(declination) - sind(latitude) * cosd(declination) * cosd(hourAngle);
  const east = -cosd(declination) * sind(hourAngle);
  return { altitude: asind(up), azimuth: norm360(atan2d(east, north)) };
}

export function sunPosition(utcMs: number, latitude: number, longitude: number): SunPosition {
  const day = sunDay(utcMs);
  const hourAngle = hourAngleAt(utcMs, longitude, day.equationOfTime);
  return { ...day, hourAngle, ...altAz(latitude, day.declination, hourAngle) };
}

/** Refraction in degrees for an altitude without refraction (NOAA's approximation). */
export function refraction(altitude: number): number {
  if (altitude > 85) return 0;
  const t = tand(altitude);
  let seconds: number;
  if (altitude > 5) seconds = 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5;
  else if (altitude > -0.575)
    seconds =
      1735 + altitude * (-518.2 + altitude * (103.4 + altitude * (-12.79 + altitude * 0.711)));
  else seconds = -20.774 / t;
  return seconds / 3600;
}

/**
 * Sunrise, sunset and solar noon as UTC milliseconds for the solar day whose noon is nearest to
 * `utcNoonMs`. Like NOAA, the sun's position is worked out again at the time that was found.
 */
export function riseSet(utcNoonMs: number, latitude: number, longitude: number): RiseSet {
  const transit = (near: number) =>
    near - hourAngleAt(near, longitude, sunDay(near).equationOfTime) * 240_000;
  const noon = transit(transit(utcNoonMs));

  const halfDay = (atMs: number) => {
    const { declination } = sunDay(atMs);
    return (
      (cosd(RISE_ZENITH) - sind(latitude) * sind(declination)) /
      (cosd(latitude) * cosd(declination))
    );
  };
  const atNoon = halfDay(noon);
  if (atNoon <= -1) return { kind: 'polar-day', noon };
  if (atNoon >= 1) return { kind: 'polar-night', noon };

  const find = (side: 1 | -1) => {
    let ms = noon + side * acosd(atNoon) * 240_000;
    for (let i = 0; i < 3; i++) {
      const angle = side * acosd(clamp(halfDay(ms), -1, 1));
      const now = hourAngleAt(ms, longitude, sunDay(ms).equationOfTime);
      ms += norm180(angle - now) * 240_000;
    }
    return ms;
  };
  return { kind: 'normal', rise: find(-1), set: find(1), noon };
}
