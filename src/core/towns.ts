/**
 * Coordinates from GeoNames (https://www.geonames.org, CC BY 4.0), read through the Open-Meteo
 * geocoding service on 2026-12-29 and rounded to 0.001 degrees, about 100 metres.
 */
export interface Town {
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  zone: string;
}

type Row = readonly [
  name: string,
  country: string,
  latitude: number,
  longitude: number,
  zone: string,
];

const regions: Record<string, readonly Row[]> = {
  'Britain and Ireland': [
    ['Dublin', 'Ireland', 53.333, -6.249, 'Europe/Dublin'],
    ['Edinburgh', 'UK', 55.952, -3.196, 'Europe/London'],
    ['Galway', 'Ireland', 53.272, -9.051, 'Europe/Dublin'],
    ['London', 'UK', 51.509, -0.126, 'Europe/London'],
    ['St Ives', 'UK', 50.209, -5.487, 'Europe/London'],
    ['Whitby', 'UK', 54.488, -0.615, 'Europe/London'],
  ],
  Europe: [
    ['Amsterdam', 'Netherlands', 52.374, 4.89, 'Europe/Amsterdam'],
    ['Athens', 'Greece', 37.984, 23.728, 'Europe/Athens'],
    ['Bergen', 'Norway', 60.393, 5.324, 'Europe/Oslo'],
    ['Berlin', 'Germany', 52.524, 13.411, 'Europe/Berlin'],
    ['Brussels', 'Belgium', 50.85, 4.349, 'Europe/Brussels'],
    ['Bucharest', 'Romania', 44.432, 26.106, 'Europe/Bucharest'],
    ['Budapest', 'Hungary', 47.498, 19.04, 'Europe/Budapest'],
    ['Copenhagen', 'Denmark', 55.676, 12.566, 'Europe/Copenhagen'],
    ['Dubrovnik', 'Croatia', 42.641, 18.109, 'Europe/Zagreb'],
    ['Gdańsk', 'Poland', 54.352, 18.649, 'Europe/Warsaw'],
    ['Helsinki', 'Finland', 60.17, 24.935, 'Europe/Helsinki'],
    ['Istanbul', 'Türkiye', 41.014, 28.95, 'Europe/Istanbul'],
    ['Kyiv', 'Ukraine', 50.455, 30.524, 'Europe/Kyiv'],
    ['Las Palmas', 'Spain', 28.102, -15.416, 'Atlantic/Canary'],
    ['Lisbon', 'Portugal', 38.725, -9.15, 'Europe/Lisbon'],
    ['Lviv', 'Ukraine', 49.838, 24.023, 'Europe/Kyiv'],
    ['Madrid', 'Spain', 40.416, -3.703, 'Europe/Madrid'],
    ['Marseille', 'France', 43.297, 5.381, 'Europe/Paris'],
    ['Munich', 'Germany', 48.137, 11.575, 'Europe/Berlin'],
    ['Odesa', 'Ukraine', 46.486, 30.744, 'Europe/Kyiv'],
    ['Oslo', 'Norway', 59.913, 10.746, 'Europe/Oslo'],
    ['Palermo', 'Italy', 38.117, 13.364, 'Europe/Rome'],
    ['Paris', 'France', 48.853, 2.349, 'Europe/Paris'],
    ['Prague', 'Czechia', 50.088, 14.421, 'Europe/Prague'],
    ['Reykjavik', 'Iceland', 64.135, -21.895, 'Atlantic/Reykjavik'],
    ['Riga', 'Latvia', 56.946, 24.106, 'Europe/Riga'],
    ['Rome', 'Italy', 41.892, 12.511, 'Europe/Rome'],
    ['Seville', 'Spain', 37.383, -5.973, 'Europe/Madrid'],
    ['Stockholm', 'Sweden', 59.329, 18.069, 'Europe/Stockholm'],
    ['Tallinn', 'Estonia', 59.437, 24.754, 'Europe/Tallinn'],
    ['Tromsø', 'Norway', 69.649, 18.955, 'Europe/Oslo'],
    ['Venice', 'Italy', 45.437, 12.333, 'Europe/Rome'],
    ['Vienna', 'Austria', 48.208, 16.372, 'Europe/Vienna'],
    ['Vilnius', 'Lithuania', 54.689, 25.28, 'Europe/Vilnius'],
    ['Warsaw', 'Poland', 52.23, 21.012, 'Europe/Warsaw'],
    ['Zürich', 'Switzerland', 47.367, 8.55, 'Europe/Zurich'],
  ],
  Africa: [
    ['Cairo', 'Egypt', 30.063, 31.25, 'Africa/Cairo'],
    ['Cape Town', 'South Africa', -33.926, 18.423, 'Africa/Johannesburg'],
    ['Dakar', 'Senegal', 14.694, -17.444, 'Africa/Dakar'],
    ['Marrakesh', 'Morocco', 31.634, -8.0, 'Africa/Casablanca'],
    ['Nairobi', 'Kenya', -1.283, 36.817, 'Africa/Nairobi'],
  ],
  Asia: [
    ['Dubai', 'UAE', 25.077, 55.309, 'Asia/Dubai'],
    ['Hong Kong', 'China', 22.25, 114.167, 'Asia/Hong_Kong'],
    ['Jerusalem', 'Israel', 31.769, 35.216, 'Asia/Jerusalem'],
    ['Kathmandu', 'Nepal', 27.702, 85.321, 'Asia/Kathmandu'],
    ['Mumbai', 'India', 19.073, 72.883, 'Asia/Kolkata'],
    ['Sapporo', 'Japan', 43.067, 141.35, 'Asia/Tokyo'],
    ['Singapore', 'Singapore', 1.367, 103.8, 'Asia/Singapore'],
    ['Tokyo', 'Japan', 35.69, 139.692, 'Asia/Tokyo'],
  ],
  'Australia and the Pacific': [
    ['Adelaide', 'Australia', -34.929, 138.599, 'Australia/Adelaide'],
    ['Auckland', 'New Zealand', -36.849, 174.763, 'Pacific/Auckland'],
    ['Dunedin', 'New Zealand', -45.874, 170.504, 'Pacific/Auckland'],
    ['Hobart', 'Australia', -42.879, 147.329, 'Australia/Hobart'],
    ['Honolulu', 'USA', 21.307, -157.858, 'Pacific/Honolulu'],
    ['Perth', 'Australia', -31.952, 115.861, 'Australia/Perth'],
    ['Sydney', 'Australia', -33.868, 151.207, 'Australia/Sydney'],
  ],
  'The Americas': [
    ['Anchorage', 'USA', 61.218, -149.9, 'America/Anchorage'],
    ['Bridgetown', 'Barbados', 13.107, -59.62, 'America/Barbados'],
    ['Buenos Aires', 'Argentina', -34.613, -58.377, 'America/Argentina/Buenos_Aires'],
    ['Chicago', 'USA', 41.85, -87.65, 'America/Chicago'],
    ['Denver', 'USA', 39.739, -104.985, 'America/Denver'],
    ['Halifax', 'Canada', 44.643, -63.577, 'America/Halifax'],
    ['Lima', 'Peru', -12.043, -77.028, 'America/Lima'],
    ['Mexico City', 'Mexico', 19.428, -99.128, 'America/Mexico_City'],
    ['New York', 'USA', 40.714, -74.006, 'America/New_York'],
    ['Quito', 'Ecuador', -0.23, -78.525, 'America/Guayaquil'],
    ['Rio de Janeiro', 'Brazil', -22.906, -43.182, 'America/Sao_Paulo'],
    ['San Francisco', 'USA', 37.775, -122.419, 'America/Los_Angeles'],
    ["St. John's", 'Canada', 47.565, -52.709, 'America/St_Johns'],
    ['Ushuaia', 'Argentina', -54.811, -68.316, 'America/Argentina/Ushuaia'],
    ['Vancouver', 'Canada', 49.25, -123.119, 'America/Vancouver'],
  ],
};

const slug = (name: string) =>
  name
    .replace('ø', 'o')
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9 -]/g, '')
    .trim()
    .replace(/[ -]+/g, '-')
    .toLowerCase();

export const TOWNS: readonly { region: string; towns: readonly Town[] }[] = Object.entries(
  regions,
).map(([region, rows]) => ({
  region,
  towns: rows.map(([name, country, latitude, longitude, zone]) => ({
    id: slug(name),
    name,
    country,
    latitude,
    longitude,
    zone,
  })),
}));

const byId = new Map(TOWNS.flatMap((r) => r.towns).map((t) => [t.id, t]));

export const townById = (id: string): Town | undefined => byId.get(id);

/** Browsers may know a zone by an older name, such as Europe/Kiev. */
const canonical = (zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone }).resolvedOptions().timeZone;

/** The listed town of a time zone, best the one the zone is named after. */
export function townOfZone(zone: string): Town | undefined {
  let wanted: string;
  try {
    wanted = canonical(zone);
  } catch {
    return undefined;
  }
  const same = [...byId.values()].filter((t) => canonical(t.zone) === wanted);
  const name = slug((zone.split('/').pop() ?? '').replaceAll('_', ' '));
  return same.find((t) => t.id === name) ?? same[0];
}

/** The listed town nearest to a point, for guessing its time zone. */
export function nearestTown(latitude: number, longitude: number): Town {
  const rad = Math.PI / 180;
  const cosine = (t: Town) =>
    Math.sin(latitude * rad) * Math.sin(t.latitude * rad) +
    Math.cos(latitude * rad) *
      Math.cos(t.latitude * rad) *
      Math.cos((longitude - t.longitude) * rad);
  return [...byId.values()].reduce((best, t) => (cosine(t) > cosine(best) ? t : best));
}
