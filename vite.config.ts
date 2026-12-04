import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Écume – le Strava du surf',
        short_name: 'Écume',
        description: 'Le Strava du surf, où chaque session devient une preuve pour une eau propre. Avec Surfrider Foundation.',
        lang: 'fr',
        start_url: '/app', // the installed app skips the landing page
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F4FBFA',
        theme_color: '#0B2545',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell is fully precached so the app opens in airplane mode.
        // woff2: the self-hosted fonts, so the app keeps its look offline.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff2}'],
        // The "Espace Surfrider" dashboard (map + charts) needs the network anyway:
        // don't make every surfer's phone download it.
        globIgnores: ['**/Dashboard-*.{js,css}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
})
