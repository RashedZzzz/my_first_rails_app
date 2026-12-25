import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained HTML file: works by double-click, no server or internet needed.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'play', emptyOutDir: true, chunkSizeWarningLimit: 6000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 },
})
