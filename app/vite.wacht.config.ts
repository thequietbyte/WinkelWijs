import { defineConfig } from 'vite'

// Bundelt src/wacht-app.ts tot één bestand zonder imports, voor de controle op de achtergrond in de Android-app.
export default defineConfig({
  mode: 'android',
  publicDir: false,
  build: {
    outDir: 'dist-android',
    emptyOutDir: false,
    lib: { entry: 'src/wacht-app.ts', formats: ['iife'], name: 'wacht', fileName: () => 'wacht.js' },
  },
})
