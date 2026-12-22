/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'WinkelWijs',
        short_name: 'WinkelWijs',
        description: 'Slimmer boodschappen doen voor het hele gezin',
        lang: 'nl-BE',
        theme_color: '#0f5b43',
        background_color: '#eef5f0',
        display: 'standalone',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // De bonlezer is groot (~7 MB): pas bewaren zodra iemand voor het eerst scant of importeert.
        globIgnores: ['ocr/**', 'assets/pdf*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(ocr\/|assets\/pdf)/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'bonlezer' },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/data\/(winkels|prijzen-[a-z]+)\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'winkels' },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
})
