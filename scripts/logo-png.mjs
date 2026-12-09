// Maakt de PNG's van het logo en het deelplaatje met de Chromium van Playwright.
// Gebruik: node scripts/logo-png.mjs   (na python3 scripts/logo.py)
// Schrijft public/icon-192.png, public/icon-512.png, public/apple-touch-icon.png en public/og-image.png.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const icon = readFileSync(`${root}public/icon.svg`, 'utf8');
const font = readFileSync(`${root}node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2`).toString('base64');

const browser = await chromium.launch();
async function shoot(html, width, height, out) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}public/${out}` });
  await page.close();
}

const square = (size) => `<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon}`;
await shoot(square(512), 512, 512, 'icon-512.png');
await shoot(square(192), 192, 192, 'icon-192.png');
await shoot(square(180), 180, 180, 'apple-touch-icon.png');

// Deelplaatje voor berichtenapps: het logo op een rood vlak, rechts naam en belofte.
await shoot(
  `<style>
    @font-face { font-family: S; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
    html, body { margin: 0; }
    body { width: 1200px; height: 630px; display: flex; font-family: S, sans-serif; background: #fff; color: #1b1714; }
    .logo { width: 630px; height: 630px; flex: none; }
    .logo svg { width: 100%; height: 100%; display: block; }
    .tekst { display: flex; flex-direction: column; justify-content: center; padding: 0 64px; }
    h1 { font-size: 112px; font-weight: 800; letter-spacing: -0.035em; margin: 0; line-height: 1; }
    p { font-size: 40px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.2; margin: 28px 0 0; }
    small { display: block; margin-top: 30px; font-size: 26px; font-weight: 500; color: #6c6359; line-height: 1.35; }
  </style>
  <div class="logo">${icon}</div>
  <div class="tekst">
    <h1>à point</h1>
    <p>Ontdek, proef en beoordeel kaas</p>
    <small>Duizenden kazen en 2.400 kaasmakers uit de hele wereld. Zie wat andere proevers ervan vinden.</small>
  </div>`,
  1200,
  630,
  'og-image.png',
);
await browser.close();
console.log('icon-192.png, icon-512.png, apple-touch-icon.png en og-image.png geschreven');
