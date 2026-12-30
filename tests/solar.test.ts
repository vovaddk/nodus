import { describe, expect, it } from 'vitest';
import { norm180 } from '../src/core/angles.ts';
import { hourAngleAt, riseSet, sunDay, sunPosition } from '../src/core/solar.ts';
import { toCivil, type CivilTime } from '../src/core/clock.ts';

/**
 * U.S. Naval Observatory, Celestial Navigation Data, https://aa.usno.navy.mil/data/celnav, read
 * on 2026-12-29: declination, Greenwich hour angle, altitude without refraction, azimuth.
 */
const almanac: [string, number, number, string, number, number, number, number][] = [
  ['Greenwich', 51.4769, -0.0005, '2026-06-21T09:00Z', 23.43793, 314.552385, 45.404745, 111.370944],
  ['Greenwich', 51.4769, -0.0005, '2026-06-21T15:00Z', 23.437664, 44.538741, 45.930578, 247.70122],
  [
    'Greenwich',
    51.4769,
    -0.0005,
    '2026-12-21T13:30Z',
    -23.437052,
    22.975977,
    12.411878,
    201.512491,
  ],
  ['Kyiv', 50.4501, 30.5234, '2026-03-20T12:00Z', -0.045442, 358.140786, 33.924648, 215.315632],
  ['Sydney', -33.8688, 151.2093, '2026-01-15T01:00Z', -21.152963, 192.692245, 70.927894, 52.319116],
  ['Sydney', -33.8688, 151.2093, '2026-06-21T05:00Z', 23.437868, 254.56149, 18.042277, 316.256391],
  ['Quito', -0.1807, -78.4678, '2026-09-23T15:00Z', -0.241823, 46.917832, 58.450194, 90.167864],
  ['Singapore', 1.3521, 103.8198, '2026-04-10T03:00Z', 7.916337, 224.656472, 57.920833, 77.188509],
  ['Tromsø', 69.6492, 18.9553, '2026-06-21T23:00Z', 23.436638, 164.520573, 3.119518, 3.193542],
  [
    'Reykjavik',
    64.1466,
    -21.9426,
    '2026-05-01T17:00Z',
    15.229443,
    75.736734,
    29.007836,
    242.903481,
  ],
  ['Honolulu', 21.3069, -157.8583, '2026-07-15T22:30Z', 21.401959, 155.985651, 88.253339, 86.53956],
  [
    'Cape Town',
    -33.9249,
    18.4241,
    '2026-11-03T08:00Z',
    -15.099073,
    304.111684,
    51.37598,
    70.189716,
  ],
  ['Ushuaia', -54.8019, -68.303, '2026-02-11T19:00Z', -13.830804, 101.456397, 41.600115, 314.75525],
  ['Denver', 39.7392, -104.9903, '2030-10-12T18:00Z', -7.611932, 93.400712, 41.449825, 164.593198],
];

describe('sun position against the U.S. Naval Observatory', () => {
  it.each(almanac)('%s %d %d at %s', (_, lat, lon, time, dec, gha, altitude, azimuth) => {
    const utc = Date.parse(time.replace('Z', ':00Z'));
    const sun = sunPosition(utc, lat, lon);
    expect(Math.abs(sun.declination - dec)).toBeLessThan(0.01);
    expect(Math.abs(norm180(hourAngleAt(utc, 0, sun.equationOfTime) - gha))).toBeLessThan(0.01);
    expect(Math.abs(sun.altitude - altitude)).toBeLessThan(0.01);
    // Close to the zenith a small shift on the sky is a large change of azimuth.
    const onSky = Math.abs(norm180(sun.azimuth - azimuth)) * Math.cos((altitude * Math.PI) / 180);
    expect(onSky).toBeLessThan(0.01);
  });
});

describe('worked examples of Meeus, Astronomical Algorithms', () => {
  // Examples 25.a and 28.a; the results are also printed in the documentation of PyMeeus.
  const day = sunDay(Date.UTC(1992, 9, 13));

  it('declination on 13 October 1992 is -7 degrees 47 minutes 06 seconds', () => {
    expect(day.declination).toBeCloseTo(-(7 + 47 / 60 + 6 / 3600), 3);
  });

  it('equation of time on 13 October 1992 is 13 min 42.6 s, within 1 s', () => {
    expect(Math.abs(day.equationOfTime * 60 - (13 * 60 + 42.6))).toBeLessThan(1);
  });
});

describe('sunrise and sunset against the U.S. Naval Observatory', () => {
  /** https://aa.usno.navy.mil/data/RS_OneDay, read on 2026-12-29. Rounded to the minute there. */
  const days: [string, number, number, string, [number, number, number], string, string, string][] =
    [
      ['Greenwich', 51.4769, -0.0005, 'Europe/London', [2026, 6, 21], '04:43', '13:02', '21:21'],
      ['Kyiv', 50.4501, 30.5234, 'Europe/Kyiv', [2026, 12, 21], '07:56', '11:56', '15:56'],
      ['Sydney', -33.8688, 151.2093, 'Australia/Sydney', [2026, 1, 15], '05:59', '13:04', '20:09'],
      ['Quito', -0.1807, -78.4678, 'America/Guayaquil', [2026, 9, 23], '06:03', '12:06', '18:09'],
      [
        'Ushuaia',
        -54.8019,
        -68.303,
        'America/Argentina/Ushuaia',
        [2026, 6, 21],
        '09:59',
        '13:35',
        '17:11',
      ],
      [
        'Honolulu',
        21.3069,
        -157.8583,
        'Pacific/Honolulu',
        [2026, 7, 15],
        '05:58',
        '12:37',
        '19:16',
      ],
      [
        'Reykjavik',
        64.1466,
        -21.9426,
        'Atlantic/Reykjavik',
        [2026, 5, 1],
        '05:00',
        '13:25',
        '21:52',
      ],
    ];
  const seconds = (c: CivilTime) => c.minutes;
  const parse = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

  it.each(days)('%s', (_, lat, lon, zone, [y, m, d], rise, noon, set) => {
    const found = riseSet(Date.UTC(y, m - 1, d, 12) - lon * 240_000, lat, lon);
    if (found.kind !== 'normal') throw new Error(found.kind);
    const near = (ms: number, text: string) =>
      expect(Math.abs(seconds(toCivil(ms, zone)) - parse(text))).toBeLessThanOrEqual(1);
    near(found.rise, rise);
    near(found.noon, noon);
    near(found.set, set);
  });

  it('knows the midnight sun and the polar night in Tromsø', () => {
    expect(riseSet(Date.UTC(2026, 5, 21, 11), 69.6492, 18.9553).kind).toBe('polar-day');
    expect(riseSet(Date.UTC(2026, 11, 21, 11), 69.6492, 18.9553).kind).toBe('polar-night');
  });
});

it('declination peaks at the solstices of 2026 as the almanac gives them', () => {
  // https://aa.usno.navy.mil/data/Earth_Seasons: 21 June 08:24 UT and 21 December 20:50 UT.
  const june = Date.UTC(2026, 5, 21, 8, 24);
  const december = Date.UTC(2026, 11, 21, 20, 50);
  const day = 86_400_000;
  for (const [at, sign] of [
    [june, 1],
    [december, -1],
  ] as const) {
    const top = sign * sunDay(at).declination;
    expect(top).toBeGreaterThan(sign * sunDay(at - day).declination);
    expect(top).toBeGreaterThan(sign * sunDay(at + day).declination);
  }
  // Equinox 20 March 14:46 UT: the sun crosses the equator.
  expect(Math.abs(sunDay(Date.UTC(2026, 2, 20, 14, 46)).declination)).toBeLessThan(0.01);
});
