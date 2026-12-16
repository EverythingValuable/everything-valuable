import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// Runs without the Base44 build plugin. The "@" shortcut points at src/, as before.
export default defineConfig({
  logLevel: 'error',
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // During `npm run dev`, send /api to a local `wrangler pages dev` (see SETUP.md)
    proxy: { '/api': 'http://localhost:8788' },
  },
});
