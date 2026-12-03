import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    workbox: { skipWaiting: true, clientsClaim: true, navigateFallback: 'index.html', runtimeCaching: [{ urlPattern: /data\/.*\.json$/, handler: 'NetworkFirst', options: { cacheName: 'data', networkTimeoutSeconds: 4 } }] },
    manifest: { name: 'EGX Market - TradinGo', short_name: 'EGX Market', description: 'البورصة المصرية: أسعار، فرص، قائمة مراقبة', lang: 'ar', dir: 'rtl', theme_color: '#0f766e', background_color: '#0b1220', display: 'standalone', start_url: './',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
  })],
})
