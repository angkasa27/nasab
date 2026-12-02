import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served from the root of nasab.asaa.dev: the landing page at / (Indonesian) and /en/ (English), the
// editor at /app/.
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: { rolldownOptions: { input: { main: 'index.html', en: 'en/index.html', app: 'app/index.html' } } },
})
