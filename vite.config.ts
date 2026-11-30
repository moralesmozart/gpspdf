import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  // Project site: https://moralesmozart.github.io/gpspdf/
  base: command === 'build' ? '/gpspdf/' : '/',
  plugins: [react()],
}))
