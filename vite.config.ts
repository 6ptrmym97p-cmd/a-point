/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

const DESCRIPTION = 'Ontdek kazen en kaasmakers uit de hele wereld, beoordeel wat je proeft en zie wat andere proevers ervan vinden.';

function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'lokaal';
  }
}

const origin = (url?: string) => {
  try {
    return url ? new URL(url).origin : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Kop van index.html bij het bouwen:
 * - Content-Security-Policy: alleen eigen scripts, en verbindingen met Wikimedia en (als ingesteld) Supabase en Sentry.
 * - Deelvoorbeeld (Open Graph): met SITE_URL (de workflow vult die in) wordt het plaatje een volledig adres, zoals WhatsApp en co. eisen.
 */
function htmlHead(env: Record<string, string>): Plugin {
  const site = env.SITE_URL ? env.SITE_URL.replace(/\/?$/, '/') : undefined;
  const connect = [
    "'self'",
    'data:', // back-up importeren leest foto's uit data-URL's
    'https://*.wikipedia.org',
    // Commons stuurt foto's door naar wisselende servers (upload., thumb.); daarom alle van Wikimedia.
    'https://*.wikimedia.org',
    origin(env.VITE_SUPABASE_URL),
    origin(env.VITE_SENTRY_DSN),
  ].filter(Boolean);
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.wikimedia.org",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'a-point-html-head',
    apply: 'build',
    // Direct na <meta charset>, vóór alle scripts: dan geldt de policy voor de hele pagina.
    transformIndexHtml(html) {
      const meta = (attrs: Record<string, string>) =>
        `<meta ${Object.entries(attrs)
          .map(([k, v]) => `${k}="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`)
          .join(' ')} />`;
      const tags = [meta({ 'http-equiv': 'Content-Security-Policy', content: csp })];
      if (site)
        tags.push(
          meta({ property: 'og:url', content: site }),
          meta({ property: 'og:image', content: `${site}og-image.png` }),
          meta({ property: 'og:image:width', content: '1200' }),
          meta({ property: 'og:image:height', content: '630' }),
          meta({ property: 'og:image:alt', content: 'à point: ontdek, proef en beoordeel kaas' }),
          meta({ name: 'twitter:image', content: `${site}og-image.png` }),
          `<link rel="canonical" href="${site}" />`,
        );
      return html.replace(/(<meta charset="UTF-8" \/>)/, `$1\n    ${tags.join('\n    ')}`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // Relatieve paden: werkt op Vercel, Netlify, een eigen domein én in een submap op GitHub Pages.
    base: './',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __APP_COMMIT__: JSON.stringify(commit()),
    },
    build: {
      // Leesbare foutmeldingen in de foutmonitoring; de code is toch openbaar. Kaarten worden niet vooraf opgeslagen voor offline.
      sourcemap: true,
      rolldownOptions: {
        output: {
          // Bibliotheken en de catalogus elk in een eigen bestand: na een update van de app hoeven die niet opnieuw te worden opgehaald.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
              { name: 'dexie', test: /node_modules[\\/](dexie|dexie-react-hooks)[\\/]/ },
              { name: 'catalogus', test: /src[\\/]data[\\/](catalog|catalog-lists|catalog-makers|catalog-wikidata|catalog-wikidata-meer|catalog-images|makers)\.json/ },
            ],
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      htmlHead(env),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'à point',
          short_name: 'à point',
          description: DESCRIPTION,
          lang: 'nl',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#ffffff',
          theme_color: '#ffffff',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest,woff2}'],
          // Het deelplaatje is alleen voor berichtenapps, niet voor offline gebruik.
          globIgnores: ['og-image.png'],
          navigateFallback: 'index.html',
          // Catalogusfoto's van Wikimedia Commons: eenmaal bekeken, daarna ook offline.
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.hostname.endsWith('.wikimedia.org'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'kaasfotos',
                expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 180 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Wikipedia-inleidingen per kaas: eenmaal gelezen, daarna ook offline.
              urlPattern: ({ url }) => url.hostname.endsWith('.wikipedia.org') && url.pathname.startsWith('/api/rest_v1/page/summary/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'wikipedia',
                expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 90 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
    server: { host: true },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'supabase/**/*.test.ts'] },
  };
});
