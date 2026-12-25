// Optional local launcher. Serves one file to this computer only (127.0.0.1) and opens the browser.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const page = readFileSync(new URL('../play/index.html', import.meta.url)), port = Number(process.env.PORT) || 4318, url = `http://127.0.0.1:${port}/`
createServer((q, r) => { if (q.url !== '/' && q.url !== '/index.html') { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); r.end(page) }).on('error', e => { console.log(e.code === 'EADDRINUSE' ? `Already running. Open ${url}` : e.message); process.exit(1) }).listen(port, '127.0.0.1', () => {
  console.log(`Section Head is running at ${url}\nClose this window to stop it.`); if (process.env.NO_OPEN) return
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
})
