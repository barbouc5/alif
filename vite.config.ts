import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export function createAlifViteConfig({pwa = true} = {}) {
  const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8');
  const appVersion = gradle.match(/^\s*versionName\s+["']([^"']+)["']/m)?.[1];
  if (!appVersion) throw new Error('Missing Android versionName in android/app/build.gradle');

  return {
    define: { __ALIF_APP_VERSION__: JSON.stringify(appVersion) },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        disable: !pwa,
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'favicon-48x48.png',
          'alif-mba-apple-touch-icon.png',
          'alif-mba-icon-144.png',
          'alif-mba-icon-192.png',
          'alif-mba-icon-512.png',
          'alif-mba-icon-maskable-512.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Alif',
          short_name: 'Alif',
          description: "Jeu éducatif interactif pour enfants afin d'apprendre la langue arabe avec des mini-jeux et des récompenses ludiques.",
          theme_color: '#0284C7',
          background_color: '#F7F9FC',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'fr',
          icons: [
            {
              src: '/alif-mba-icon-144.png',
              sizes: '144x144',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/alif-mba-icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/alif-mba-icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/alif-mba-icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp,woff,woff2,mp3,json}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                url.pathname.startsWith('/src/assets/') &&
                /\.(?:png|jpg|jpeg|svg|webp)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'app-images-cache-v2',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
}

export default defineConfig(() => createAlifViteConfig());
