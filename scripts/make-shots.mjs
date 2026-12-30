/**
 * Pictures for the README and for links to the page, from the built page:
 * `npm run build && npm run shots`. Starts its own server and stops it again.
 */
/* global document, innerHeight, scrollTo, scrollY -- used inside the page */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const DAY = '?at=whitby&day=2027-05-12&time=15:20';
const NIGHT = '?at=whitby&day=2027-01-12&time=21:12';

const server = await preview({ preview: { host: '127.0.0.1', port: 5433, strictPort: true } });
const browser = await chromium.launch();

async function shot(path, { width, height, search = DAY, at = null }) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`http://127.0.0.1:5433/nodus/${search}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
  await page.evaluate(() => document.fonts.ready);
  if (at) {
    await page.evaluate(([id, share]) => {
      const top = document.getElementById(id).getBoundingClientRect().top + scrollY;
      scrollTo({ top: top - innerHeight * share, behavior: 'instant' });
    }, at);
    // The shadow follows the scroll with a little delay.
    await page.waitForTimeout(1500);
  }
  await page.screenshot({ path });
  await page.close();
}

await mkdir('docs', { recursive: true });
await Promise.all([
  shot('public/og.png', { width: 1200, height: 630 }),
  shot('docs/day.png', { width: 1440, height: 900 }),
  shot('docs/night.png', { width: 1440, height: 900, search: NIGHT }),
]);
await shot('docs/turn.png', {
  width: 1440,
  height: 900,
  search: `${DAY}&wall=135`,
  at: ['turn', 0.12],
});

await browser.close();
await server.close();
