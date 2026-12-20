import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
export default defineConfig({
  base: './',
  plugins: [solid()],
  build: { rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
})
