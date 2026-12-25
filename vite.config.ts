import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/artbot/',
  optimizeDeps: { exclude: ['cactus-needle'] },
  plugins: [react()],
  build: { target: 'es2022' },
})
