import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // GitHub Pages serves this site under /kharcha/.
  base: '/kharcha/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Kharcha — Expense Tracker',
        short_name: 'Kharcha',
        description: 'Track daily expenses in any currency. Works offline.',
        theme_color: '#0e7a4f',
        background_color: '#f4f2ec',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/kharcha/',
        scope: '/kharcha/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
