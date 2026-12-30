import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { DAY, expect, NIGHT, open, test } from './helpers.ts';

const PARTS = ['rod', 'turn', 'watch', 'year', 'take', 'night'];
const art = (page: Page) => page.locator('#light').innerHTML();

const show = (page: Page, id: string) =>
  page.evaluate((x) => {
    const top = document.getElementById(x)!.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top - innerHeight * 0.2, behavior: 'instant' });
  }, id);

const toFoot = (page: Page) =>
  page.evaluate(() => {
    scrollTo({ top: 1e6, behavior: 'instant' });
  });

test.describe('the day in the scroll', () => {
  test('moves the shadow and ends at night', async ({ page }) => {
    await open(page);
    let last = await art(page);
    for (const id of ['turn', 'watch', 'year']) {
      await show(page, id);
      await expect.poll(() => art(page)).not.toBe(last);
      last = await art(page);
    }
    await toFoot(page);
    await expect(page.locator('html')).toHaveClass(/night/);
    await expect(page.locator('#light path')).toHaveCount(0);
    await expect(page.locator('[data-out="night-text"]')).toHaveText(
      'The dial has nothing to say until 07:54.',
    );
    // The chosen moment is still the same.
    expect(page.url()).toContain(DAY);
  });

  test('takes the numerals as places on the page', async ({ page }) => {
    await open(page);
    const nav = page.getByRole('navigation', { name: 'Hours of the day, as places on this page' });
    await nav.getByRole('link', { name: '12: why your watch disagrees' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#watch')).toBeFocused();
    // At that place the shadow stands on 12: straight down from the middle.
    await expect
      .poll(async () => {
        const path = page.locator('#light path').last();
        const d = (await path.count()) ? await path.getAttribute('d') : '';
        const xs = [...(d ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
        const middle = xs.reduce((a, b) => a + b, 0) / xs.length;
        return Math.abs(middle - page.viewportSize()!.width / 2);
      })
      .toBeLessThan(3);
  });

  test('stays light on the way from the day to the first part', async ({ page }) => {
    await open(page);
    const dark = await page.evaluate(async () => {
      const end = document.getElementById('rod')!.getBoundingClientRect().top;
      let nights = 0;
      for (let y = 0; y <= end; y += end / 40) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        if (document.documentElement.classList.contains('night')) nights++;
      }
      return nights;
    });
    expect(dark).toBe(0);
  });

  test('has something to read at every hour', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const hours = await page
      .locator('#hours a')
      .evaluateAll((all) => all.map((a) => (a as HTMLElement).dataset.hour!));
    expect(hours.length).toBeGreaterThan(6);
    for (const hour of hours) {
      await page.locator(`#hours a[data-hour="${hour}"]`).click();
      await expect
        .poll(
          () =>
            page.evaluate(
              () =>
                [...document.querySelectorAll('main :is(h2, p, dt, label, legend, .chart, .side)')]
                  .map((el) => el.getBoundingClientRect())
                  .filter(
                    (r) =>
                      r.width > 2 && r.bottom > innerHeight * 0.15 && r.top < innerHeight * 0.7,
                  ).length,
            ),
          { message: `at ${hour}` },
        )
        .toBeGreaterThan(0);
    }
  });

  test('stands still for those who want no motion, until the night', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const before = await page.locator('#light path').last().getAttribute('d');
    await show(page, 'watch');
    await expect(page.locator('html')).toHaveClass(/reading/);
    await expect(page.locator('#light path').last()).toHaveAttribute('d', before!);
    await toFoot(page);
    await expect(page.locator('html')).toHaveClass(/night/);
  });

  test('runs a day on its own and stops', async ({ page }) => {
    await open(page);
    await show(page, 'rod');
    const button = page.locator('#play-day');
    await button.click();
    await expect(button).toHaveText('Stop');
    const one = await art(page);
    await expect.poll(() => art(page)).not.toBe(one);
    await button.click();
    await expect(button).toHaveText('Let a day run');
  });
});

test.describe('the wall', () => {
  test('is turned with the slider: word, hours and address follow', async ({ page }) => {
    await open(page);
    await show(page, 'turn');
    const slider = page.getByRole('slider', { name: 'Direction from true north' });
    const hours = page.locator('#hours');
    const before = await hours.innerHTML();
    await slider.fill('225');
    await expect(page.locator('#word')).toHaveText('southwest');
    await expect(slider).toHaveAttribute('aria-valuetext', 'southwest, 225 degrees');
    await expect.poll(() => hours.innerHTML()).not.toBe(before);
    await expect(page).toHaveURL(/wall=225/);
    await page.getByRole('slider', { name: 'Leaning' }).fill('10');
    await expect(page.locator('#lean-out')).toHaveText('10° back');
    await expect(page).toHaveURL(/lean=10/);
    await expect(page.locator('[data-out="year-text"]')).not.toContainText('3,570');
  });

  test('takes the place of the device only after a click', async ({ context, page }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 48.2, longitude: 16.37 });
    await open(page);
    await expect(page.locator('#town')).toHaveValue('whitby');
    await page.locator('#locate').click();
    await expect(page.locator('#locate-said')).toContainText('Found.');
    await expect(page.locator('#town')).toHaveValue('own');
    await expect(page).toHaveURL(/lat=48.2&lon=16.37/);
  });

  test('copes when the browser does not allow that', async ({ page }) => {
    await open(page);
    await page.locator('#locate').click();
    await expect(page.locator('#locate-said')).toHaveText(/did not allow it|could not find/);
    await expect(page.locator('#town')).toHaveValue('whitby');
  });
});

test.describe('the watch', () => {
  test('adds up in public and follows the day of the year', async ({ page }) => {
    await open(page);
    const sum = page.locator('.sum dd');
    await expect(sum).toHaveText(['12:00:00', '+2 min 28 s', '−3 min 38 s', '+1 h', '12:58:50']);
    await page.getByRole('slider', { name: 'Day of the year' }).fill('42');
    await expect(page.locator('#day-out')).toHaveText('11 February');
    await expect(sum.nth(2)).toHaveText('+14 min 12 s');
    await expect(sum.nth(3)).toHaveText('0 min');
    await expect(page).toHaveURL(/day=2027-02-11/);
  });

  test('names the areas of the year, clear of one another', async ({ page }) => {
    for (const time of ['12:00', '18:00', '23:00']) {
      await open(page, `?at=kyiv&day=2027-05-12&time=${time}`);
      await expect(page.locator('.areas .in-lit')).toHaveText('sun on this wall');
      await expect(page.locator('.areas .in-night')).toHaveText('night');
      await expect(page.locator('.now-word')).toHaveText('chosen moment');
      const met = await page.evaluate(() => {
        const words = [...document.querySelectorAll('.areas span, .now-word, .clock span')]
          .filter((el) => el.getClientRects().length)
          .map((el) => el.getBoundingClientRect());
        return words.filter((p, i) =>
          words.some(
            (q, j) =>
              i !== j &&
              p.left < q.right &&
              p.right > q.left &&
              p.top < q.bottom &&
              p.bottom > q.top,
          ),
        ).length;
      });
      expect(met, time).toBe(0);
    }
  });

  test('gives both charts as tables', async ({ page }) => {
    await open(page);
    await page.getByText('The curve as a table').click();
    await expect(page.locator('[data-out="eq-rows"] tr')).toHaveCount(12);
    await expect(page.locator('[data-out="eq-rows"] tr').nth(10)).toContainText('+16 min 2');
    await page.getByText('The year as a table').click();
    await expect(page.locator('[data-out="year-rows"] tr')).toHaveCount(12);
  });
});

test.describe('the drawing', () => {
  const take = async (page: Page, name: string) => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name, exact: true }).click(),
    ]);
    return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
  };

  test('is a file at true size with the chosen words, finish and hours', async ({ page }) => {
    await open(page);
    const finish = page.getByRole('group', { name: 'Finish' });
    await expect(finish.getByRole('radio', { name: 'Painted plaster' })).toBeChecked();
    await finish.getByRole('radio', { name: 'Cut slate' }).check();
    await page.getByRole('group', { name: 'Hours' }).getByRole('radio').first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Clock time' })).toBeChecked();
    await expect(page.locator('.plate .p-eight')).toHaveAttribute('d', /M/);
    await page.getByLabel('Words on the dial').fill('Lente <hora> 日');
    await page.getByRole('slider', { name: 'Width of the dial' }).fill('1250');
    await expect(page.locator('.plate .p-slate')).toHaveCount(1);
    await expect(page.locator('[data-out="take-note"]')).toContainText('1250 by 1250 mm');
    await expect(page.locator('[data-out="take-note"]')).toContainText('has no 日');
    const dial = await take(page, 'Take the drawing');
    expect(dial.name).toBe('nodus-whitby-180-dial.svg');
    expect(dial.text).toContain('width="1250mm" height="1250mm"');
    expect(dial.text).toContain('LENTE &lt;HORA&gt;');
    expect(dial.text).toContain('id="analemma"');
    const rod = await take(page, 'Take the rod');
    expect(rod.name).toBe('nodus-whitby-180-rod.svg');
    expect(rod.text).toContain('35.51 degrees from the face');
    await expect(page.locator('#take-said')).toHaveText('The rod is in your downloads.');
    // The same dial comes back from the address.
    await expect(page).toHaveURL(/hours=clock&finish=slate&size=1250&motto=/);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByLabel('Words on the dial')).toHaveValue('Lente <hora> 日');
    await expect(page.getByRole('radio', { name: 'Cut slate' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Clock time' })).toBeChecked();
  });

  test('shows typed words where the file has them', async ({ page }) => {
    await open(page);
    for (const words of ['Lente hora', 'Every hour of the sun is counted here now']) {
      await page.getByLabel('Words on the dial').fill(words);
      await page.getByLabel('Words on the dial').blur();
      const { text } = await take(page, 'Take the drawing');
      // The lettering of the file, laid over the dial on the page.
      const [file, typed] = await page.evaluate((svg) => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const plate = document.querySelector<SVGSVGElement>('.plate')!;
        const d = doc.querySelector('#lettering path:last-of-type')!.getAttribute('d')!;
        const copy = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        copy.setAttribute('d', d);
        copy.setAttribute('transform', 'scale(1.11111)');
        plate.append(copy);
        const a = copy.getBoundingClientRect();
        copy.remove();
        const input = document.querySelector<HTMLInputElement>('#motto')!;
        const pen = document.createElement('canvas').getContext('2d')!;
        const style = getComputedStyle(input);
        pen.font = `${style.fontWeight} ${style.fontSize} Jost`;
        pen.letterSpacing = style.letterSpacing;
        const box = input.getBoundingClientRect();
        return [
          { width: a.width, x: a.x + a.width / 2, y: a.y + a.height / 2 },
          {
            width: pen.measureText(input.value.toUpperCase()).width,
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
          },
        ] as const;
      }, text);
      expect(Math.abs(typed.width / file.width - 1)).toBeLessThan(0.05);
      expect(Math.abs(typed.x - file.x)).toBeLessThan(3);
      expect(Math.abs(typed.y - file.y)).toBeLessThan(3);
    }
  });

  test('can be copied as measurements', async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page);
    await page.getByRole('button', { name: 'Copy the measurements' }).click();
    await expect(page.locator('#take-said')).toHaveText('The measurements are copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Place: Whitby/);
  });
});

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });

  test('still shows a dial, the offer and whole sentences', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('#hours a').count()).toBeGreaterThan(8);
    await expect(page.locator('#light path')).toHaveCount(6);
    await expect(page.locator('[data-out="rod-text"]')).toContainText('latitude of Whitby');
    await expect(page.locator('.plate .p-plate')).toHaveCount(1);
    await expect(page.locator('#take-plate')).toBeHidden();
    const dial = (await page.locator('.plate').boundingBox())!;
    expect(dial.width).toBeGreaterThan(Math.min(600, page.viewportSize()!.width * 0.75));
    // The writing has room, also on a phone.
    const words = (await page.locator('[data-out="rod-text"]').boundingBox())!;
    expect(words.width).toBeGreaterThan(Math.min(500, page.viewportSize()!.width * 0.65));
  });
});

test.describe('for everybody', () => {
  for (const width of [320, 390, 768, 1440])
    test(`has no sideways scroll at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, `${DAY}&wall=203`);
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(await wide()).toBeLessThanOrEqual(0);
      await page.getByText('The curve as a table').click();
      await page.getByText('The year as a table').click();
      expect(await wide()).toBeLessThanOrEqual(0);
    });

  for (const [name, search] of [
    ['by day', DAY],
    ['at night', NIGHT],
  ] as const)
    test(`has no accessibility faults ${name}`, async ({ page }) => {
      // Without motion the colours do not change while they are measured.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, search);
      for (const id of ['top', ...PARTS]) {
        await show(page, id);
        // Two versions of Playwright's types meet here; the object is the same.
        const { violations } = await new AxeBuilder({ page: page as never }).analyze();
        expect(violations.map((v) => `${id}: ${v.id} ${v.nodes[0]?.html ?? ''}`)).toEqual([]);
      }
    });

  test('can be walked through with the keyboard', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip the dial' })).toBeFocused();
    const seen: string[] = [];
    for (let i = 0; i < 60 && seen.at(-1) !== 'copy-link'; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return el ? (el.id ? el.id : el.name) : '';
      });
      if (id) seen.push(id);
    }
    for (const id of [
      'town',
      'time',
      'play-day',
      'wall',
      'lean',
      'day',
      'finish',
      'motto',
      'hours-kind',
      'size',
    ])
      expect(seen).toContain(id);
    expect(seen).toContain('take-plate');
  });
});
