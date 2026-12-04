import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'logo.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'SurfTrack – Surfrider',
        short_name: 'SurfTrack',
        description: 'Note tes sessions de surf en 15 secondes et aide Surfrider à surveiller la qualité de l’eau.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4fbff',
        theme_color: '#003a63',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell is fully precached so the app opens in airplane mode.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        // The "Espace Surfrider" dashboard (map + charts) needs the network anyway:
        // don't make every surfer's phone download it.
        globIgnores: ['**/Dashboard-*.{js,css}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
})
