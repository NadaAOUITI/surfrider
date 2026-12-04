// PWA icons generated from public/favicon.svg:
//   npx @vite-pwa/assets-generator
// Maskable and Apple icons get a full-bleed ink background (no white corners).
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

const ink = '#0B2545'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: ink } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: ink } },
  },
  images: ['public/favicon.svg'],
})
