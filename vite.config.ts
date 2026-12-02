import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served from the root of nasab.asaa.dev; /en/ is the same app with English link previews (OG tags).
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: { rolldownOptions: { input: { main: 'index.html', en: 'en/index.html' } } },
})
