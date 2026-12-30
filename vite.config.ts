import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { prerender } from './src/ui/prerender.ts';

const staticPage: Plugin = {
  name: 'nodus-static-page',
  transformIndexHtml: { order: 'pre', handler: (html) => prerender(html) },
};

/** The first picture waits for the small script that knows the time, so that it is not repainted. */
const firstPicture: Plugin = {
  name: 'nodus-first-picture',
  transformIndexHtml: {
    order: 'post',
    handler: (html) =>
      html.replace('<script type="module"', '<script type="module" blocking="render"'),
  },
};

export default defineConfig({
  base: '/nodus/',
  plugins: [staticPage, firstPicture],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  // The longest test takes about a second alone, and several on a busy computer.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000 },
});
