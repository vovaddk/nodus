/**
 * Pictures of slate and brushed metal for the samples and for the dial, made from noise:
 * `node scripts/make-materials.mjs`. The noise has a fixed seed, so the pictures stay the same.
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const SIZE = 640;
const MATERIALS = {
  // Split stone: broad low steps with fine grain on them, lit from the upper left.
  slate: `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.006 0.015" numOctaves="7" seed="11"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"/>
      <feDiffuseLighting surfaceScale="17" diffuseConstant="1.02" lighting-color="#434957">
        <feDistantLight azimuth="225" elevation="62"/>
      </feDiffuseLighting>
    </filter>`,
  // Long scratches of the brush under a slow change of light.
  metal: `<filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.0025 0.75" numOctaves="3" seed="4"/>
      <feColorMatrix values="0.34 0 0 0 0.585  0.34 0 0 0 0.587  0.34 0 0 0 0.577  0 0 0 0 1"/>
    </filter>
    <linearGradient id="g" x2="1" y2="1">
      <stop stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
      <stop offset="1" stop-color="#1c1f2e" stop-opacity=".14"/>
    </linearGradient>`,
};

await mkdir('src/art', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const [name, defs] of Object.entries(MATERIALS)) {
  const light = name === 'metal' ? '<rect width="100%" height="100%" fill="url(#g)"/>' : '';
  await page.setContent(
    `<style>body{margin:0}svg{display:block}</style><svg width="${SIZE}" height="${SIZE}"><defs>${defs}</defs><rect width="100%" height="100%" filter="url(#f)"/>${light}</svg>`,
  );
  await page.screenshot({ path: `src/art/${name}.jpg`, type: 'jpeg', quality: 62 });
}
await browser.close();
