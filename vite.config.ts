import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-student-icon.js',
        ],
        manifest: {
          id: '/',
          name: 'ডি-লিকন মডেল একাডেমী',
          short_name: 'ডি-লিকন',
          description: 'ডি-লিকন মডেল একাডেমী - ডিজিটাল রেজাল্ট, স্মার্ট আইডি ও সিকিউরিটি গেটপাস পোর্টাল',
          theme_color: '#091e42',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png?v=logo2026v2',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=logo2026v2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png?v=logo2026v2',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-student-icon.js'],
          maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
          globPatterns: isProd ? ['**/*.{js,css,html,ico,png,svg,woff2}'] : [],
          navigateFallbackDenylist: [
            /^\/api/,
            /^\/ws/,
            /^\/@vite/,
            /^\/__/,
            /^\/sw-student-icon\.js/,
            /^\/__cookie_check/,
          ],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          navigateFallback: isProd ? 'index.html' : null,
          runtimeCaching: [
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/') ||
                url.pathname.startsWith('/ws/') ||
                url.pathname.startsWith('/__/') ||
                url.pathname.includes('__cookie_check'),
              handler: 'NetworkOnly',
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
          suppressWarnings: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR === 'true' || process.env.ENABLE_HMR !== 'true' ? false : undefined,
      // Disable file watching when HMR is disabled to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' || process.env.ENABLE_HMR !== 'true' ? null : {},
    },
  };
});
