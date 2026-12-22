/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Website en Android-app nemen hetzelfde nummer uit package.json.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig(({ mode }) => ({
  define: { __VERSIE__: JSON.stringify(version) },
  build: { outDir: mode === 'android' ? 'dist-android' : 'dist' },
  plugins: [
    react(),
    // In de Android-app blijven de schermen tussen de groene balken van het toestel, op elke versie van de WebView.
    mode === 'android' && {
      name: 'zonder-viewport-fit',
      transformIndexHtml: (html: string) => html.replace(', viewport-fit=cover', ''),
    },
    VitePWA({
      // De Android-app heeft alle bestanden al bij zich.
      disable: mode === 'android',
      registerType: 'autoUpdate',
      manifest: {
        name: 'WinkelWijs',
        short_name: 'WinkelWijs',
        description: 'Slimmer boodschappen doen voor het hele gezin',
        lang: 'nl-BE',
        theme_color: '#0f5b43',
        background_color: '#eef5f0',
        display: 'standalone',
        icons: [
          { src: 'icoon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icoon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icoon-maskeerbaar-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        // De bonlezer is groot (~7 MB): pas bewaren zodra iemand voor het eerst scant of importeert.
        globIgnores: ['404.html', 'ocr/**', 'assets/pdf*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(ocr\/|assets\/pdf)/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'bonlezer-2' },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/data\/(winkels|promos|prijzen-[a-z]+)\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'winkels' },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
}))
