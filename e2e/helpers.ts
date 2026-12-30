import { test as base, expect, type Page } from '@playwright/test';

/** 12 May 2027, 15:20 in Whitby: sun on a south wall. */
export const DAY = '?at=whitby&day=2027-05-12&time=15:20';
export const NIGHT = '?at=whitby&day=2027-01-12&time=21:12';

export async function open(page: Page, search = DAY): Promise<void> {
  await page.goto(`./${search}`);
  // The writing below the first window loads on its own.
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
}

/** Every test fails on an error or a warning in the console, and on any request to elsewhere. */
export const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
      });
      page.on('request', (r) => {
        const url = r.url();
        if (!url.startsWith(baseURL!) && !/^(data|blob):/.test(url))
          problems.push(`Request: ${url}`);
      });
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
