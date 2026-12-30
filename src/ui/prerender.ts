/** Fills the page at build time, so that it shows a dial and complete sentences without a script. */
import { DEFAULTS } from '../core/config.ts';
import { fromCivil } from '../core/clock.ts';
import { solarMinutes } from '../core/correction.ts';
import { readingAt, SECTIONS } from '../core/daytime.ts';
import { TOWNS } from '../core/towns.ts';
import { wallTone } from '../core/tone.ts';
import { face, view } from '../core/view.ts';
import { windowDial, windowHours, windowShadow } from '../core/window.ts';
import { escapeXml, n } from '../draw/svg.ts';
import {
  besideShadow,
  hoursOfDay,
  numeralLinks,
  rodArt,
  shadowArt,
  ticksArt,
} from '../draw/wall.ts';
import { sunTime } from './hero-text.ts';
import { equationFor, quick, slow } from './texts.ts';
import { NAMES } from './names.ts';
import { rimFor } from './rim.ts';

/** The picture of a page that cannot know the time: half past two on 12 May in Whitby. */
const SAMPLE = { year: 2027, month: 5, day: 12, minutes: 870 };

const options = () =>
  '<option id="own-place" value="own" hidden disabled>your own place</option>' +
  TOWNS.map(
    ({ region, towns }) =>
      `<optgroup label="${escapeXml(region)}">${towns
        .map(
          (t) =>
            `<option value="${t.id}"${t.id === DEFAULTS.place.id ? ' selected' : ''}>${escapeXml(t.name)}</option>`,
        )
        .join('')}</optgroup>`,
  ).join('');

function sampleView() {
  const { place, wall, hours } = DEFAULTS;
  return view(face(place, wall, hours, SAMPLE.year), place, fromCivil(SAMPLE, place.zone), hours);
}

function wallOutputs(): Record<string, string> {
  const v = sampleView();
  const [w, h] = [1440, 900];
  const rim = rimFor(w, h, false);
  const d = windowDial(v.plane, w, h);
  const hours = hoursOfDay(windowHours(d, v.arcs, rim), v.plane, v.sun.declination);
  const shadow = windowShadow(d, v.sunVec)!;
  const tone = wallTone(v.sun.altitude, shadow.strength, true);
  const spot = besideShadow(d, shadow, rim.inner + 8, rim.figure * 0.5, 130, [])!;
  return {
    towns: options(),
    ticks: ticksArt(hours),
    shadow: shadowArt(shadow, tone.shade),
    waiting: '',
    rod: rodArt(d),
    hours: numeralLinks(hours, d, (m) => {
      const clock = v.civil.minutes + (m.hourAngle - v.sun.hourAngle) * 4;
      const to = SECTIONS[readingAt(v.day.daylight, v.civil.minutes, clock).section]!;
      return { href: `#${to}`, label: `${m.hour}: ${NAMES[to]}` };
    }),
    tag: `<span style="left:${n((spot.x / w) * 100)}%;top:${n((spot.y / h) * 100)}%;rotate:${n(spot.turn)}deg">${sunTime(solarMinutes(v.utc, v.place.longitude))}</span>`,
  };
}

export function prerender(html: string): string {
  let page = html;
  const v = sampleView();
  const e = equationFor(v);
  const all = { ...wallOutputs(), ...quick(v, e), ...slow(v, DEFAULTS, e) };
  for (const [id, content] of Object.entries(all)) {
    // Pieces to choose from; without a script nothing can be chosen.
    if (id.startsWith('piece-')) continue;
    const place = new RegExp(`(<[^>]*data-out="${id}"[^>]*>)`);
    if (!place.test(page)) throw new Error(`No element for data-out="${id}"`);
    page = page.replace(place, (tag) => tag + content);
  }
  return page;
}
