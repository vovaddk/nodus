/** The one state of the page. Everything on it is worked out again from `config` and the moment. */
import { fromCivil, toCivil } from '../core/clock.ts';
import { configSearch, DEFAULTS, parseConfig, placeOf, type Config } from '../core/config.ts';
import { townOfZone } from '../core/towns.ts';
import { face, nextShadow, view, type Face, type NextShadow, type View } from '../core/view.ts';

export interface Shown {
  config: Config;
  view: View;
  /** The page follows the present until the visitor chooses a moment. */
  live: boolean;
  /** Null while there is a shadow. */
  next: NextShadow | null;
}

type Listener = (now: Shown, before: Shown | null) => void;

const homeTown = townOfZone(new Intl.DateTimeFormat().resolvedOptions().timeZone);
const home = homeTown ? placeOf(homeTown) : DEFAULTS.place;

let config = parseConfig(location.search, home);
let faceKey = '';
let currentFace: Face;
let shown: Shown | null = null;
let frame = 0;
let urlTimer = 0;
const listeners: Listener[] = [];

function compute(): Shown {
  const { place, wall, hours, moment } = config;
  const now = Date.now();
  const year = moment?.date.year ?? toCivil(now, place.zone).year;
  const { latitude, longitude, zone } = place;
  const key = [latitude, longitude, zone, wall.azimuth, wall.lean, hours, year].join();
  if (key !== faceKey) {
    currentFace = face(place, wall, hours, year);
    faceKey = key;
  }
  const utc = moment ? fromCivil({ ...moment.date, minutes: moment.minutes }, zone) : now;
  return {
    config,
    view: view(currentFace, place, utc, hours),
    live: !moment,
    next: nextShadow(currentFace, place, utc),
  };
}

function render(): void {
  cancelAnimationFrame(frame);
  frame = 0;
  const before = shown;
  shown = compute();
  for (const f of listeners) f(shown, before);
}

const schedule = () => {
  frame ||= requestAnimationFrame(render);
};

export const get = (): Shown => (shown ??= compute());

export function subscribe(f: Listener): void {
  listeners.push(f);
  f(get(), null);
}

function saveUrl(): void {
  clearTimeout(urlTimer);
  // Browsers limit how often the address may change.
  urlTimer = window.setTimeout(() => {
    history.replaceState(history.state, '', configSearch(config) + location.hash);
  }, 250);
}

export function change(patch: Partial<Config>): void {
  config = { ...config, ...patch };
  schedule();
  saveUrl();
}

export const shareUrl = () => new URL(configSearch(config), location.href.split(/[?#]/)[0]).href;

setInterval(() => {
  if (!document.hidden && !config.moment) schedule();
}, 15_000);
addEventListener('popstate', () => {
  config = parseConfig(location.search, home);
  schedule();
});
