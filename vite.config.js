import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  // Android's WebView and the local dev server serve the game from the root.
  base: mode === 'pages' ? '/marble-runner-3d/' : '/',
  plugins: mode === 'pages' ? [VitePWA({
    registerType: 'autoUpdate',
    injectRegister: 'script-defer',
    manifest: {
      id: './',
      name: 'Marble Runner',
      short_name: 'Marble Runner',
      description: '다섯 개의 네온 트랙을 질주하는 3D 아케이드 게임',
      lang: 'ko',
      start_url: './',
      scope: './',
      display: 'fullscreen',
      theme_color: '#070621',
      background_color: '#070621',
      icons: [
        { src: 'marble-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'marble-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'marble-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,woff,woff2}'],
      skipWaiting: true,
      clientsClaim: true,
      cleanupOutdatedCaches: true,
    },
  })] : [],
}))
