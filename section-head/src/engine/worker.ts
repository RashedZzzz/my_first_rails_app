import { doJob, type Job } from '../coach/jobs'
import { runPair, type RunSpec, type Row } from './compare'
let stop = false
/** `at` limits the work to some of the pairs, so several workers can share one comparison. `live` sends rows as they finish. */
self.onmessage = async (e: MessageEvent<{ cmd: 'run' | 'cancel' | 'jobs'; spec?: RunSpec; at?: number[]; live?: boolean; jobs?: [number, Job][] }>) => {
  if (e.data.cmd === 'cancel') { stop = true; return }
  if (e.data.cmd === 'jobs') { try { for (const [i, j] of e.data.jobs!) self.postMessage({ type: 'job', i, r: doJob(j) }); self.postMessage({ type: 'done' }) } catch (x) { self.postMessage({ type: 'error', message: String(x) }) } return }
  stop = false; const spec = e.data.spec!, live = e.data.live, at = e.data.at ?? Array.from({ length: spec.n }, (_, i) => i), rows: Row[][] = [], t0 = performance.now(); let last = 0, fresh: [number, Row[]][] = []
  for (let j = 0; j < at.length && !stop; j++) {
    try { const r = runPair(spec, at[j]); if (live) fresh.push([at[j], r]); else rows.push(r) } catch (x) { self.postMessage({ type: 'error', message: String(x) }); return }
    const now = performance.now(); if (now - last > 120) { last = now; self.postMessage(live ? { type: 'rows', rows: fresh } : { type: 'progress', done: j + 1, n: spec.n }); fresh = []; await new Promise(r => setTimeout(r)) } // yields so cancel is heard
  }
  if (live && fresh.length) self.postMessage({ type: 'rows', rows: fresh }); self.postMessage({ type: 'done', rows, cancelled: stop, ms: performance.now() - t0 })
}
