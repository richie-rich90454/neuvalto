import { defineConfig } from 'vite'
import solid from '@solidjs/vite-plugin'
export default defineConfig({
  base: './',
  plugins: [solid()],
  build: { rollupOptions: { output: { manualChunks(id) { if (id.includes('node_modules/three')) return 'three' } } } },
})
