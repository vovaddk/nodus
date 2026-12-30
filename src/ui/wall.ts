/** The dial that stays on the wall while the writing passes. */
import { formatMinutes, fromCivil, toCivil, zoneOffset, type CivilDate } from '../core/clock.ts';
import type { Place } from '../core/config.ts';
import { solarMinutes } from '../core/correction.ts';
import { readingAt, scrollMinutes, SECTIONS, type Reading } from '../core/daytime.ts';
import { sunVector } from '../core/dial.ts';
import { clockMinutes, litDay } from '../core/exposure.ts';
import { sunDay, sunPosition } from '../core/solar.ts';
import { css, cssShare, wallTone } from '../core/tone.ts';
import type { Vec2 } from '../core/vec.ts';
import {
  ASIDE,
  FROM_ITS_END,
  hourAngleAtPoint,
  windowDial,
  windowHours,
  windowShadow,
  type WindowDial,
  type WindowShadow,
} from '../core/window.ts';
import {
  besideShadow,
  clearOfRod,
  hoursOfDay,
  markBoxes,
  numeralLinks,
  rodArt,
  rodBoxes,
  rodPresence,
  shadowArt,
  shadowGrip,
  shadowOutline,
  ticksArt,
  wayOfTheTip,
  type Box,
} from '../draw/wall.ts';
import { n } from '../draw/svg.ts';
import { announcer, byId, reducedMotion, write } from './dom.ts';
import { nextText, sunTime, whenText } from './hero-text.ts';
import { NAMES } from './names.ts';
import { shadowAfterNight } from './after-night.ts';
import { rimFor } from './rim.ts';
import { change, get, subscribe, type Shown } from './store.ts';

const root = document.documentElement;
const layer = byId('dial');
const slider = byId<HTMLInputElement>('time');
const grip = byId<SVGPathElement>('grip');
const lines = byId('lines');
const night = byId('night-words');
const say = announcer('said');

let place: Reading = { section: -1, read: 0 };
/** Clock minutes while a day runs on its own. */
let run: number | null = null;
let dial: WindowDial | null = null;
let frame = 0;

/** Set by the part that loads later; until then the numerals are plain links. */
export const travel: { to: ((r: Reading) => void) | null } = { to: null };

const inFirstWindow = () => place.section < 0 && place.read < 0.4;
const atFoot = () => place.section === SECTIONS.length - 1 && run === null;

function momentOf({ view: v }: Shown): number {
  const { year, month, day, minutes } = v.civil;
  const still = reducedMotion.matches && !atFoot();
  const m = run ?? (still ? minutes : scrollMinutes(v.day.daylight, minutes, place));
  return run === null && m === minutes
    ? v.utc
    : fromCivil({ year, month, day, minutes: Math.round(m * 4) / 4 }, v.place.zone);
}

function draw(): void {
  frame = 0;
  const shown = get();
  const { view: v } = shown;
  const { plane } = v;
  const width = layer.clientWidth;
  const height = layer.clientHeight;
  const rim = rimFor(width, height, !inFirstWindow());
  const d = (dial = windowDial(plane, width, height, look()));
  const asleep = atFoot();
  const next = asleep ? shadowAfterNight(v) : shown.next;

  const utc = momentOf(shown);
  const sun = sunPosition(utc, v.place.latitude, v.place.longitude);
  // The page ends at night, also where the sun does not set.
  const altitude = asleep ? Math.min(sun.altitude, -10) : sun.altitude;
  const shadow = asleep ? null : windowShadow(d, sunVector(plane, sun.declination, sun.hourAngle));
  const tone = wallTone(altitude, shadow?.strength ?? 0, sun.hourAngle > 0);

  root.style.setProperty('--wall', css(tone.wall));
  root.style.setProperty('--ink', css(tone.ink));
  root.style.setProperty('--shade', cssShare(tone.shade));
  root.style.setProperty('--figure', `${rim.figure}px`);
  root.style.setProperty('--rim', `${rim.inner}px`);
  // The same in the first window, so that the page keeps its height when the writing begins.
  root.style.setProperty('--margin', `${rimFor(width, height, true).inner}px`);
  root.classList.toggle('night', tone.night);
  root.classList.toggle('reading', !inFirstWindow());

  const hours = hoursOfDay(windowHours(d, v.arcs, rim), plane, sun.declination);
  const start = v.civil.minutes;
  const offset = zoneOffset(utc, v.place.zone);
  // Without a shadow, the place of the next one is marked.
  let waiting: WindowShadow | null = null;
  if (!shadow && next && (inFirstWindow() || asleep)) {
    const s = sunPosition(next.clear, v.place.latitude, v.place.longitude);
    waiting = windowShadow(d, sunVector(plane, s.declination, s.hourAngle));
  }
  const mark = shadow ?? waiting;
  if (mark && (inFirstWindow() || asleep)) keepInLight(mark.to[0] < mark.from[0]);
  let crowded = false;
  if (inFirstWindow()) {
    const { offsetLeft: left, offsetTop: top, offsetWidth: w, offsetHeight: h } = lines;
    const by = clearOfRod(d, { left, top, right: left + w, bottom: top + h }, rim.inner * 0.6);
    // On a small screen there may be no room for long words; then the rod steps back.
    crowded = !by;
    lines.style.translate = by ? `${n(by[0])}px ${n(by[1])}px` : '';
  }
  root.style.setProperty('--rod', n(crowded ? 0.16 : 1 - (1 - rodPresence(d)) * aside()));
  const taken =
    asleep || inFirstWindow() ? wordsBox(asleep ? night : lines, rim.figure * 0.5) : null;
  const view = `0 0 ${width} ${height}`;
  byId('back').setAttribute('viewBox', view);
  byId('light').setAttribute('viewBox', view);
  byId('front').setAttribute('viewBox', view);
  write({
    ticks: ticksArt(hours),
    shadow: shadow ? shadowArt(shadow, tone.shade) : '',
    waiting:
      waiting && next
        ? `<path d="${shadowOutline(waiting)}"/>${wayOfTheTip(d, sunDay(next.clear).declination, taken)}`
        : '',
    rod: rodArt(d),
    hours: numeralLinks(hours, d, (h) => {
      const clock = clockMinutes(h.hourAngle, v.place.longitude, sun.equationOfTime, offset);
      const to = SECTIONS[readingAt(v.day.daylight, start, clock).section]!;
      return { href: `#${to}`, label: `${h.hour}: ${NAMES[to]}` };
    }),
  });
  grip.setAttribute('d', mark && inFirstWindow() ? shadowGrip(mark, 22) : '');
  grip.style.display = inFirstWindow() ? '' : 'none';

  let said = sunTime(solarMinutes(utc, v.place.longitude));
  if (!shadow && next) {
    const c = toCivil(next.clear, v.place.zone);
    said = `at ${formatMinutes(c.minutes)} it lies here`;
  }
  const spot =
    mark && inFirstWindow()
      ? besideShadow(d, mark, rim.figure, rim.figure * 0.42, said.length * 8.4, [
          ...(taken ? [taken] : []),
          ...rodBoxes(d, 9),
          ...markBoxes(hours, rim.figure * 0.7, 9),
        ])
      : null;
  write({
    tag: spot
      ? `<span style="left:${n(spot.x)}px;top:${n(spot.y)}px;rotate:${n(spot.turn)}deg">${said}</span>`
      : '',
  });
}

/** Puts the words on the side where the shadow is not. */
function keepInLight(left: boolean): void {
  if (root.classList.contains('shadow-left') === left) return;
  root.classList.toggle('shadow-left', left);
  if (root.classList.contains('dragging') && !reducedMotion.matches)
    lines.animate({ opacity: [0, 1] }, 400);
}

/** 0 in the first window, 1 where the writing is. */
const aside = () => (place.section < 0 ? Math.min(1, Math.max(0, (place.read - 0.3) / 0.6)) : 1);

/** While somebody reads, the rod is seen nearly from its end and leaves room for the writing. */
const look = () => ASIDE + (FROM_ITS_END - ASIDE) * aside();

/** Where writing stands in the window, with some room round it. */
function wordsBox(words: HTMLElement, room: number): Box {
  const r = words.getBoundingClientRect();
  return { left: r.left - room, top: r.top - room, right: r.right + room, bottom: r.bottom + room };
}

const redraw = () => {
  frame ||= requestAnimationFrame(draw);
};

export function setReading(r: Reading): void {
  if (r.section === place.section && Math.abs(r.read - place.read) < 1e-5) return;
  place = r;
  redraw();
}

export function setRun(minutes: number | null): void {
  run = minutes;
  redraw();
}

function words(shown: Shown): void {
  const { view: v } = shown;
  const next = nextText(shown);
  write({ when: whenText(shown), next });
  byId('next').hidden = !next;
  byId('to-now').hidden = shown.live;
  slider.value = String(v.civil.minutes);
  const says = v.lit ? sunTime(solarMinutes(v.utc, v.place.longitude)) : next;
  slider.setAttribute('aria-valuetext', `${whenText(shown)} ${v.place.name}. ${says}`);
}

const dateOf = ({ year, month, day }: CivilDate): CivilDate => ({ year, month, day });

/** The time of the shadow under the finger, kept inside the hours of sun on the wall. */
function timeAt(
  point: Vec2,
  date: CivilDate,
  at: Place,
): { date: CivilDate; minutes: number } | null {
  const { view: v } = get();
  if (!dial) return null;
  const day = litDay(v.plane, at, date);
  const raw = clockMinutes(
    hourAngleAtPoint(dial, point),
    at.longitude,
    day.sun.equationOfTime,
    zoneOffset(fromCivil({ ...date, minutes: 720 }, at.zone), at.zone),
  );
  let best: number | null = null;
  let miss = Infinity;
  for (const { from, to } of day.spans)
    for (const turn of [-1440, 0, 1440]) {
      const m = raw + turn;
      const inside = Math.min(Math.max(m, from + 2), to - 2);
      if (Math.abs(inside - m) >= miss) continue;
      miss = Math.abs(inside - m);
      best = inside;
    }
  if (best === null) return null;
  const minutes = Math.round(best);
  return minutes >= 0 && minutes < 1440 ? { date, minutes } : null;
}

function startDragging(): void {
  let hold: { date: CivilDate; dx: number; dy: number } | null = null;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const { view: v, next } = get();
    const date = dateOf(!v.lit && next ? toCivil(next.first, v.place.zone) : v.civil);
    hold = { date, dx: 0, dy: 0 };
    grip.setPointerCapture(e.pointerId);
    root.classList.add('dragging');
  });
  grip.addEventListener('pointermove', (e) => {
    if (!hold) return;
    const moment = timeAt([e.clientX, e.clientY], hold.date, get().view.place);
    if (moment) change({ moment });
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    grip.addEventListener(end, () => {
      hold = null;
      root.classList.remove('dragging');
    });
}

export function startWall(): void {
  startDragging();
  slider.addEventListener('input', () => {
    change({ moment: { date: dateOf(get().view.civil), minutes: Number(slider.value) } });
  });
  byId('to-now').addEventListener('click', () => {
    change({ moment: null });
    slider.focus({ preventScroll: true });
  });
  byId('hours').addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a') : null;
    if (!link || !travel.to || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const { view: v } = get();
    const hour = Number(link.dataset.hour);
    const offset = zoneOffset(v.utc, v.place.zone);
    const minutes = clockMinutes((hour - 12) * 15, v.place.longitude, v.sun.equationOfTime, offset);
    travel.to(readingAt(v.day.daylight, v.civil.minutes, minutes));
  });
  new ResizeObserver(redraw).observe(layer);
  subscribe((shown, before) => {
    words(shown);
    if (before) say(slider.getAttribute('aria-valuetext') ?? '');
    redraw();
  });
  // At once, so that the first picture is the right one.
  cancelAnimationFrame(frame);
  draw();
}
