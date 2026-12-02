import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served from the root of nasab.asaa.dev. Indonesian: the landing page at /, the editor at /app/.
// English: the same under /en/ (a path, not ?lang=, so link previews can differ per language).
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: { rolldownOptions: { input: { main: 'index.html', app: 'app/index.html', en: 'en/index.html', enApp: 'en/app/index.html' } } },
})
