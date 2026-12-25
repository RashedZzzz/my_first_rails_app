import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
// The built page also carries a rule that stops the browser making any network request.
const CSP = "default-src 'none'; script-src 'unsafe-inline' blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'"
const lock = { name: 'no-network', apply: 'build' as const, transformIndexHtml: (h: string) => h.replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}">`) }
// One self-contained HTML file: works by double-click, no server or internet needed.
export default defineConfig({
  plugins: [react(), lock, viteSingleFile()],
  build: { outDir: 'play', emptyOutDir: true, chunkSizeWarningLimit: 6000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 },
})
