import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // Android's WebView and the local dev server serve the game from the root.
  base: mode === 'pages' ? '/marble-runner-3d/' : '/',
}))
