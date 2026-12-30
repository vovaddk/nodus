/** The writing on the wall below the first window: loads after it. */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { daysInYear, fromDayOfYear } from '../core/clock.ts';
import { cleanMotto, FINISHES, ownPlace, SIZE, type Config } from '../core/config.ts';
import { SECTIONS, type Reading } from '../core/daytime.ts';
import { gnomonFile, mottoSize, plateFile, specification } from '../draw/sheet.ts';
import { alongSky, skyStart } from '../draw/sky.ts';
import type { EquationYear } from '../draw/charts.ts';
import { byId, reducedMotion, write } from './dom.ts';
import { change, get, shareUrl, subscribe, type Shown } from './store.ts';
import { dayNumber, equationFor, quick, slow } from './texts.ts';
import { setReading, setRun, travel } from './wall.ts';

gsap.registerPlugin(ScrollTrigger);

const input = (id: string) => byId<HTMLInputElement>(id);

/** Where on the way down each part begins; the last value is the foot of the page. */
let starts: number[] = [];

function measure(): void {
  const tops = SECTIONS.map(
    (id) => byId(id).getBoundingClientRect().top + scrollY - innerHeight * 0.3,
  );
  starts = [0, ...tops, document.documentElement.scrollHeight - innerHeight];
}

function readingFor(y: number): Reading {
  for (let i = starts.length - 2; i >= 0; i--) {
    const [a, b] = [starts[i]!, starts[i + 1]!];
    if (y >= a || i === 0)
      return { section: i - 1, read: Math.min(1, Math.max(0, (y - a) / Math.max(1, b - a))) };
  }
  return { section: -1, read: 0 };
}

function followScroll(): void {
  measure();
  // The shadow is a little slower than the hand.
  const follow = { y: scrollY };
  const move = gsap.quickTo(follow, 'y', {
    duration: 0.5,
    ease: 'power3',
    onUpdate: () => setReading(readingFor(follow.y)),
  });
  const update = () => {
    if (reducedMotion.matches) setReading(readingFor(scrollY));
    else move(scrollY);
  };
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: update,
    onRefresh: () => {
      measure();
      update();
    },
  });
  new ResizeObserver(() => {
    measure();
    // Safely: a refresh in the middle of a scroll would stop it.
    ScrollTrigger.refresh(true);
  }).observe(byId('main'));
  setReading(readingFor(scrollY));

  travel.to = ({ section, read }) => {
    const [a, b] = [starts[section + 1]!, starts[section + 2]!];
    // An hour before the first part leads to its beginning, with the drawing in full view.
    const down = read === 0 ? innerHeight * 0.2 : (b - a) * read;
    scrollTo({ top: a + down, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    byId(SECTIONS[section]!).focus({ preventScroll: true });
  };
}

/** A button that lets time run and stops it again. Without motion, time goes in a few steps. */
function player(id: string, seconds: number, step: (share: number) => void, done: () => void) {
  const button = byId<HTMLButtonElement>(id);
  const label = button.textContent;
  let clock: gsap.core.Tween | null = null;
  const stop = () => {
    clock?.kill();
    clock = null;
    button.textContent = label;
    done();
  };
  button.addEventListener('click', () => {
    if (clock) {
      stop();
      return;
    }
    const time = { share: 0 };
    clock = gsap.to(time, {
      share: 1,
      duration: seconds,
      ease: reducedMotion.matches ? 'steps(8)' : 'none',
      onUpdate: () => step(time.share),
      onComplete: stop,
    });
    button.textContent = 'Stop';
  });
}

function startPlayers(): void {
  player(
    'play-day',
    9,
    (share) => {
      const { from, to } = get().view.day.daylight ?? { from: 0, to: 1440 };
      setRun(from - 40 + (to - from + 80) * share);
    },
    () => setRun(null),
  );
  let before: Config['moment'] | undefined;
  player(
    'play-year',
    14,
    (share) => {
      const { config, view } = get();
      if (before === undefined) before = config.moment;
      const { year, minutes } = view.civil;
      const day = 1 + Math.round(share * (daysInYear(year) - 1));
      change({ moment: { date: fromDayOfYear(year, day), minutes } });
    },
    () => {
      if (before !== undefined) change({ moment: before });
      before = undefined;
    },
  );
}

function startLocate(): void {
  const answer = byId('locate-said');
  const button = byId<HTMLButtonElement>('locate');
  button.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      answer.textContent = 'This browser cannot tell its place. Choose the nearest town instead.';
      return;
    }
    answer.textContent = 'Asking the device.';
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
        change({ place: ownPlace(coords.latitude, coords.longitude, zone) });
        answer.textContent = 'Found. The place stays in this browser and in the address bar.';
      },
      (e) => {
        answer.textContent =
          e.code === e.PERMISSION_DENIED
            ? 'The browser did not allow it. Choose the nearest town instead.'
            : 'The device could not find its place. Choose the nearest town instead.';
      },
      { timeout: 12_000, maximumAge: 600_000 },
    );
  });
}

function save(name: string, content: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'image/svg+xml' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

function startTaking(): void {
  const said = byId('take-said');
  const file = (what: string) => {
    const { config } = get();
    return `nodus-${config.place.id ?? 'own-place'}-${config.wall.azimuth}-${what}.svg`;
  };
  byId('take-plate').addEventListener('click', () => {
    const { view, config } = get();
    save(file('dial'), plateFile(view, config));
    said.textContent = 'The drawing is in your downloads.';
  });
  byId('take-rod').addEventListener('click', () => {
    const { view, config } = get();
    save(file('rod'), gnomonFile(view, config));
    said.textContent = 'The rod is in your downloads.';
  });
  const copy = (id: string, text: () => string, done: string) => {
    byId(id).addEventListener('click', () => {
      navigator.clipboard.writeText(text()).then(
        () => (said.textContent = done),
        () => (said.textContent = 'The browser did not allow copying.'),
      );
    });
  };
  copy('copy-link', shareUrl, 'The address is copied. It opens this same dial.');
  copy('copy-text', () => specification(get().view, get().config), 'The measurements are copied.');
}

function startFields(): void {
  const on = (id: string, act: (value: string) => Partial<Config> | null, type = 'input') => {
    byId<HTMLInputElement | HTMLSelectElement>(id).addEventListener(type, (e) => {
      const patch = act((e.currentTarget as HTMLInputElement).value);
      if (patch) change(patch);
    });
  };
  const wall = () => get().config.wall;
  const start = () => skyStart(get().config.place.latitude);
  on('wall', (x) => ({ wall: { ...wall(), azimuth: (Number(x) + start()) % 360 } }));
  on('lean', (x) => ({ wall: { ...wall(), lean: Number(x) } }));
  on('day', (x) => {
    const { year, minutes } = get().view.civil;
    return { moment: { date: fromDayOfYear(year, Number(x)), minutes } };
  });
  on('size', (x) => ({ size: Number(x) }));
  on('motto', (x) => ({ motto: cleanMotto(x) }));
  const pick = (id: string, act: (value: string) => Partial<Config>) => {
    byId(id).addEventListener('change', (e) => {
      change(act((e.target as HTMLInputElement).value));
    });
  };
  pick('finish', (x) => ({ finish: FINISHES.find((f) => f === x) ?? 'painted' }));
  pick('hours-kind', (x) => ({ hours: x === 'clock' ? 'clock' : 'solar' }));
}

function showFields({ config, view }: Shown): void {
  const { day, of } = dayNumber(view);
  const values: Record<string, string | number> = {
    lean: config.wall.lean,
    day,
    size: config.size,
  };
  input('day').max = String(of);
  // Both ends are the same direction; leave the slider at the end where it is.
  const along = alongSky(config.wall.azimuth, config.place.latitude);
  if (Number(input('wall').value) % 360 !== along) input('wall').value = String(along);
  for (const [id, value] of Object.entries(values)) input(id).value = String(value);
  for (const [name, value] of [
    ['finish', config.finish],
    ['hours-kind', config.hours],
  ])
    document.querySelector<HTMLInputElement>(`[name="${name}"][value="${value}"]`)!.checked = true;
  if (cleanMotto(input('motto').value) !== config.motto) input('motto').value = config.motto;
  input('motto').style.setProperty('--size', String(mottoSize(config.motto)));
  input('wall').setAttribute(
    'aria-valuetext',
    `${byId('word').textContent}, ${config.wall.azimuth} degrees`,
  );
  input('day').setAttribute('aria-valuetext', byId('day-out').textContent);
  input('size').setAttribute('aria-valuetext', `${config.size} millimetres`);
  input('lean').setAttribute('aria-valuetext', byId('lean-out').textContent);
}

export function startWriting(): void {
  input('size').min = String(SIZE.min);
  input('size').max = String(SIZE.max);
  let year = '';
  let equation: EquationYear | null = null;
  let pause = 0;
  let slowKey = '';
  const later = () => {
    const { view, config } = get();
    write(slow(view, config, equation!));
  };
  subscribe((shown, before) => {
    const { view, config } = shown;
    const key = `${view.civil.year} ${view.place.zone}`;
    if (key !== year) equation = equationFor(view);
    year = key;
    write(quick(view, equation!, shown.live));
    showFields(shown);
    const { wall, place, hours, finish, size, motto } = config;
    // The names in the picture of the year make room for the mark of the moment.
    const mark = [dayNumber(view).day, Math.round(view.civil.minutes / 30)];
    const next = JSON.stringify([key, wall, place, hours, finish, size, motto, mark]);
    if (next === slowKey) return;
    slowKey = next;
    clearTimeout(pause);
    if (before) pause = window.setTimeout(later, 90);
    else later();
  });
  startFields();
  startPlayers();
  startLocate();
  startTaking();
  followScroll();
}
