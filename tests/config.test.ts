import { describe, expect, it } from 'vitest';
import { isZone } from '../src/core/clock.ts';
import {
  cleanMotto,
  configSearch,
  DEFAULTS,
  MOTTO_LENGTH,
  ownPlace,
  parseConfig,
  placeOf,
  type Config,
} from '../src/core/config.ts';
import { nearestTown, townOfZone, TOWNS, townById } from '../src/core/towns.ts';

describe('the address bar', () => {
  it('gives back everything that was put into it', () => {
    const c: Config = {
      place: placeOf(townById('sydney')!),
      wall: { azimuth: 12, lean: -7 },
      moment: { date: { year: 2027, month: 11, day: 3 }, minutes: 9 * 60 + 5 },
      hours: 'clock',
      finish: 'slate',
      size: 1250,
      motto: 'Ave & <vale> "1/2" ½ Ґ',
    };
    expect(parseConfig(configSearch(c))).toEqual(c);
  });

  it('gives back a place of your own', () => {
    const c = { ...DEFAULTS, place: ownPlace(-12.34567, 170.5, 'Pacific/Fiji') };
    expect(c.place.latitude).toBe(-12.346);
    expect(parseConfig(configSearch(c))).toEqual(c);
  });

  it('keeps an empty address at the defaults', () => {
    expect(parseConfig('')).toEqual(DEFAULTS);
  });

  it.each([
    'at=atlantis&wall=south&lean=99&day=2027-02-30&time=25:00&hours=x&finish=gold&size=9',
    'lat=91&lon=10',
    'lat=NaN&lon=10',
    'lat=1e1&lon=10',
    'lat=50',
    'day=1800-01-01&time=10:00',
    'day=2027-05-12',
    'wall=-5&size=2401&lean=30.5',
    'at=%00&motto=%0A%09',
  ])('falls back on %s', (search) => {
    expect(parseConfig(search)).toEqual(DEFAULTS);
  });

  it('drops one bad value and keeps the good ones', () => {
    const c = parseConfig('at=kyiv&wall=370&size=600');
    expect(c.place.name).toBe('Kyiv');
    expect(c.size).toBe(600);
    expect(c.wall).toEqual(DEFAULTS.wall);
  });

  it('looks for a wall towards the sun in both hemispheres', () => {
    expect(parseConfig('at=sydney').wall.azimuth).toBe(0);
    expect(parseConfig('at=kyiv').wall.azimuth).toBe(180);
  });

  it('starts in the home town unless the address names another', () => {
    const home = placeOf(townById('kyiv')!);
    expect(parseConfig('', home).place.id).toBe('kyiv');
    expect(parseConfig('at=whitby', home).place.id).toBe('whitby');
    expect(parseConfig('at=atlantis', home).place.id).toBe('kyiv');
  });

  it('guesses a zone when the given one does not exist', () => {
    expect(parseConfig('lat=-33.9&lon=151&zone=Mars/Base').place.zone).toBe('Australia/Sydney');
  });

  it('keeps a motto on one line and within its length', () => {
    expect(cleanMotto('a\n\tb\u0000c')).toBe('a b c');
    expect(Array.from(cleanMotto('🌞'.repeat(60)))).toHaveLength(MOTTO_LENGTH);
  });
});

describe('the towns', () => {
  const all = TOWNS.flatMap((r) => r.towns);

  it('has more than sixty, each once, in both hemispheres and the tropics', () => {
    expect(all.length).toBeGreaterThan(60);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    expect(all.filter((t) => t.latitude < 0).length).toBeGreaterThan(5);
    expect(all.filter((t) => Math.abs(t.latitude) < 23.4).length).toBeGreaterThan(5);
    expect(all.some((t) => t.latitude > 66.6)).toBe(true);
  });

  it.each(all.map((t) => [t.name, t] as const))('%s has a real zone near it', (_, t) => {
    expect(isZone(t.zone)).toBe(true);
    // Zones follow borders, so a town may be far from its line, but never half a day.
    const january = new Date(Date.UTC(2027, 0, 1, 12));
    const local = Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: t.zone, hour: '2-digit', hourCycle: 'h23' })
        .formatToParts(january)
        .find((p) => p.type === 'hour')!.value,
    );
    const solar = 12 + t.longitude / 15;
    const difference = ((((local - solar) % 24) + 36) % 24) - 12;
    expect(Math.abs(difference)).toBeLessThan(3.5);
  });

  it.each([
    ['Europe/London', 'london'],
    ['Europe/Kyiv', 'kyiv'],
    ['Europe/Kiev', 'kyiv'],
    ['Australia/Sydney', 'sydney'],
  ])('knows a town for the zone %s', (zone, id) => {
    expect(townOfZone(zone)?.id).toBe(id);
  });

  it('knows no town for a zone that does not exist', () => {
    expect(townOfZone('Mars/Base')).toBeUndefined();
  });

  it('finds the nearest one across the date line', () => {
    const fiji = nearestTown(-18, -179.5);
    const same = nearestTown(-18, 180);
    expect(fiji.id).toBe(same.id);
  });
});
