import type { Page } from '@playwright/test';
import { DAY, expect, NIGHT, open, test } from './helpers.ts';

const shadow = (page: Page) => page.locator('#light path').last();
const clock = (page: Page) => page.locator('[data-out="when"]');
const sun = (page: Page) => page.locator('[data-out="tag"]');

/** The middle of the shadow at some height of the window. */
async function shadowAt(page: Page, y: number): Promise<number> {
  const d = (await page.locator('#grip').getAttribute('d'))!;
  const p = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const from = [(p[0]![0]! + p[3]![0]!) / 2, (p[0]![1]! + p[3]![1]!) / 2];
  const to = [(p[1]![0]! + p[2]![0]!) / 2, (p[1]![1]! + p[2]![1]!) / 2];
  return from[0]! + ((to[0]! - from[0]!) * (y - from[1]!)) / (to[1]! - from[1]!);
}

test.describe('the first window', () => {
  test('says what it is, in the town of the time zone', async ({ page }) => {
    await open(page, '');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This window is a sundial.');
    await expect(page.locator('#town')).toHaveValue('london');
    await expect(clock(page)).toHaveText(/^It is \d\d:\d\d in$/);
    await expect(page.getByRole('link', { name: 'Yours can hang on a wall.' })).toBeVisible();
  });

  test('shows the time by the sun beside the time on the clock', async ({ page }) => {
    await open(page);
    await expect(clock(page)).toHaveText('15:20 on 12 May in');
    await expect(sun(page)).toHaveText('14:21 by the sun');
  });

  test('is dragged by its shadow', async ({ page }) => {
    await open(page);
    const y = page.viewportSize()!.height * 0.3;
    const x = await shadowAt(page, y);
    const middle = page.viewportSize()!.width / 2;
    const goal = 2 * middle - x;
    expect(x).toBeGreaterThan(middle);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(middle, y, { steps: 5 });
    await page.mouse.move(goal, y, { steps: 5 });
    // The shadow stays under the finger.
    await expect.poll(async () => Math.abs((await shadowAt(page, y)) - goal)).toBeLessThan(6);
    await page.mouse.up();
    // As far before noon as it was after it: 9:39 by the sun.
    await expect(sun(page)).toHaveText(/^09:(3[5-9]|4[0-3]) by the sun$/);
    await expect(page).toHaveURL(/day=2027-05-12&time=10:3\d/);
  });

  test('is moved by the keyboard as well', async ({ page }) => {
    await open(page);
    const slider = page.getByRole('slider', { name: 'Time of day; the shadow follows' });
    await slider.focus();
    const before = await shadow(page).getAttribute('d');
    await page.keyboard.press('ArrowLeft');
    await expect(clock(page)).toHaveText('15:15 on 12 May in');
    await expect(slider).toHaveAttribute(
      'aria-valuetext',
      /15:15 on 12 May in Whitby\. 14:16 by the sun/,
    );
    await expect(shadow(page)).not.toHaveAttribute('d', before!);
    await page.getByRole('button', { name: 'Back to now' }).click();
    await expect(clock(page)).toHaveText(/^It is /);
    await expect(page).not.toHaveURL(/time=/);
  });

  test('has its numerals at the edge, and they move with the window', async ({ page }) => {
    await open(page);
    const nine = page.locator('#hours a[data-hour="9"]');
    const before = (await nine.boundingBox())!;
    await page.setViewportSize({ width: 900, height: 600 });
    // The numerals are written anew, so for a moment there may be none.
    await expect
      .poll(async () => (await nine.boundingBox())?.y ?? before.y)
      .not.toBeCloseTo(before.y, 0);
    for (const link of await page.locator('#hours a').all()) {
      const b = (await link.boundingBox())!;
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      expect(Math.min(x, y, 900 - x, 600 - y)).toBeLessThan(40);
      expect(Math.min(b.x, b.y, 900 - b.x - b.width, 600 - b.y - b.height)).toBeGreaterThan(-1);
    }
  });

  test('changes with the town, and turns to the north in the south', async ({ page }) => {
    await open(page);
    await page.getByLabel('Town').selectOption('Kyiv');
    await expect(page).toHaveURL(/at=kyiv/);
    await expect(page.locator('[data-out="rod-text"]')).toContainText('latitude of Kyiv');
    await open(page, '?at=sydney&day=2027-05-12&time=12:00');
    await expect(page.locator('#word')).toHaveText('north');
    // The noon sun, now in the north, stands in the middle of the horizon.
    await expect(page.locator('[data-out="sky-points"]')).toHaveText('southwestnortheastsouth');
    const slider = page.getByRole('slider', { name: 'Direction from true north' });
    await expect(slider).toHaveValue('180');
    await slider.fill('90');
    await expect(page).toHaveURL(/wall=270/);
    await expect(page.locator('#word')).toHaveText('west');
    await slider.fill('180');
    const box = async (hour: number) =>
      (await page.locator(`#hours a[data-hour="${hour}"]`).boundingBox())!.x;
    expect(await box(10)).toBeGreaterThan(await box(14));
  });

  test('falls back from nonsense in the address', async ({ page }) => {
    await open(page, '?at=atlantis&wall=x&day=2027-02-30&time=99:99&size=1');
    await expect(page.locator('#town')).toHaveValue('london');
    await expect(page.locator('#word')).toHaveText('south');
  });

  test('keeps a chosen moment', async ({ page }) => {
    await open(page);
    await expect(page.locator('#time')).toHaveValue('920');
    expect(page.url()).toContain(DAY);
  });
});

test.describe('without the sun', () => {
  for (const [width, height] of [
    [320, 568],
    [390, 660],
    [1440, 900],
  ] as const)
    test(`keeps the words clear of the numerals at ${width} by ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, NIGHT);
      const met = await page.evaluate(() => {
        const words = [...document.querySelectorAll('#lines > :not([hidden])')];
        return [...document.querySelectorAll('#hours a')].filter((a) => {
          const n = a.getBoundingClientRect();
          return words.some((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()].some(
              (w) => w.left < n.right && w.right > n.left && w.top < n.bottom && w.bottom > n.top,
            );
          });
        }).length;
      });
      expect(met).toBe(0);
    });

  test('says when the next shadow comes and marks its place', async ({ page }) => {
    await open(page, NIGHT);
    await expect(page.locator('html')).toHaveClass(/night/);
    await expect(page.locator('#next')).toHaveText(
      'The sun is down. The next shadow falls tomorrow at 08:25.',
    );
    await expect(page.locator('#light path')).toHaveCount(0);
    await expect(page.locator('.waiting path')).toHaveCount(1);
    expect(await page.locator('.waiting circle').count()).toBeGreaterThan(10);
  });

  test('lets the visitor drag to daylight', async ({ page }) => {
    await open(page, NIGHT);
    const y = page.viewportSize()!.height * 0.22;
    await page.mouse.move(await shadowAt(page, y), y);
    await page.mouse.down();
    await page.mouse.move(page.viewportSize()!.width / 2, y, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('html')).not.toHaveClass(/night/);
    await expect(clock(page)).toHaveText(/^1[12]:\d\d on 13 January in$/);
    await expect(page.locator('#next')).toBeHidden();
  });

  test('knows the wall in its own shade by day', async ({ page }) => {
    await open(page, '?at=whitby&day=2027-06-21&time=06:00');
    await expect(page.locator('#next')).toHaveText(
      /^The sun is behind this wall\. The next shadow falls today at\s08:17\.$/,
    );
    await expect(page.locator('html')).not.toHaveClass(/night/);
  });

  test('empties the wall on a day without sun', async ({ page }) => {
    await open(page, '?at=whitby&wall=0&day=2027-01-12&time=12:00');
    await expect(page.locator('#hours li')).toHaveCount(0);
    await expect(page.locator('#next')).toHaveText(
      /The next shadow falls on \d+ March at\s\d\d:\d\d\.$/,
    );
  });
});
