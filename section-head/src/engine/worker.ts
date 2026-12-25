import { runPair, type RunSpec, type Row } from './compare'
let stop = false
self.onmessage = async (e: MessageEvent<{ cmd: 'run' | 'cancel'; spec?: RunSpec }>) => {
  if (e.data.cmd === 'cancel') { stop = true; return }
  stop = false; const spec = e.data.spec!, rows: Row[][] = [], t0 = performance.now(); let last = 0
  for (let i = 0; i < spec.n && !stop; i++) {
    try { rows.push(runPair(spec, i)) } catch (x) { self.postMessage({ type: 'error', message: String(x) }); return }
    const now = performance.now(); if (now - last > 120) { last = now; self.postMessage({ type: 'progress', done: i + 1, n: spec.n }); await new Promise(r => setTimeout(r)) } // yields so cancel is heard
  }
  self.postMessage({ type: 'done', rows, cancelled: stop, ms: performance.now() - t0 })
}
