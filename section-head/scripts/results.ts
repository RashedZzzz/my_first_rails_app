/** Works out the results shown in Track, Grow and the hard calls, and writes src/content/results.json. Run it again after any change to the engine or to those cases: npm run results. Add words to redo only some parts: npm run results -- hard track grow. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { HRUNS, HSEED, looks, once, summary, type One } from '../src/coach/hard'
import { PATHS, GRUNS, GSEED, growth, midHalf, stageOf, type Half } from '../src/coach/grow'
import { middle, play, SIZES, TRUNS, TSEED, USUAL, WAYS, type Line, type WayId } from '../src/coach/track'
import { CALLS } from '../src/content/hard'
import { ENGINE_VERSION } from '../src/engine/types'
const FILE = 'src/content/results.json', seq = (n: number) => Array.from({ length: n }, (_, i) => i)
type Job = [part: string, key: string, i: number]
function work([part, key, i]: Job): unknown {
  if (part === 'hard') { const [c, s, a] = key.split('.'), C = CALLS.find(x => x.id === c)!; return once(C, C.situations.find(x => x.id === s)!, a, HSEED + i) }
  if (part === 'grow') return growth(PATHS.find(p => p.id === key)!.path, GSEED + i)
  const [n, way] = key.split('.'); const { days: _, shot: __, ...x } = play(way as WayId, { ...USUAL, n: +n }, TSEED + i); return x
}
if (isMainThread) {
  const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}, want = process.argv.slice(2), on = (p: string) => !want.length || want.includes(p) || old.engine !== ENGINE_VERSION || !old[p]
  const jobs: Job[] = [...(on('hard') ? CALLS.flatMap(c => c.situations.flatMap(s => c.answers.flatMap(a => seq(HRUNS).map((i): Job => ['hard', `${c.id}.${s.id}.${a.id}`, i])))) : []), ...(on('grow') ? PATHS.flatMap(p => seq(GRUNS).map((i): Job => ['grow', p.id, i])) : []), ...(on('track') ? SIZES.flatMap(n => WAYS.flatMap(w => seq(TRUNS).map((i): Job => ['track', `${n}.${w}`, i]))) : [])], got: Record<string, any[]> = {}
  await Promise.all(seq(Math.min(4, availableParallelism())).map(() => new Promise<void>((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else void w.terminate().then(() => ok()) }; w.on('error', no); w.on('message', ([[p, k, i], r]: [Job, unknown]) => { (got[p + '/' + k] ??= [])[i] = r; next() }); next() })))
  const hard = on('hard') ? { n: HRUNS, seed: HSEED, cells: Object.fromEntries(CALLS.map(c => [c.id, Object.fromEntries(c.situations.map(s => [s.id, Object.fromEntries(c.answers.map(a => [a.id, summary(got[`hard/${c.id}.${s.id}.${a.id}`] as One[], got[`hard/${c.id}.${s.id}.${c.still}`] as One[], c.measure)]))]))])), look: Object.fromEntries(CALLS.map(c => [c.id, Object.fromEntries(c.situations.map(s => [s.id, looks(got[`hard/${c.id}.${s.id}.${c.still}`] as One[])]))])) } : old.hard
  const grow = on('grow') ? { n: GRUNS, seed: GSEED, paths: Object.fromEntries(PATHS.map(p => [p.id, midHalf(got['grow/' + p.id] as Half[][])])), one: Object.fromEntries(PATHS.map(p => [p.id, midHalf([got['grow/' + p.id][0]])])), high: Object.fromEntries(PATHS.map(p => [p.id, (got['grow/' + p.id] as Half[][]).filter(r => stageOf(r[r.length - 1]) >= 4).length])) } : old.grow
  const track = on('track') ? { n: TRUNS, seed: TSEED, sizes: Object.fromEntries(SIZES.map(n => [n, Object.fromEntries(WAYS.map(w => [w, middle(got[`track/${n}.${w}`] as Line[])]))])) } : old.track
  writeFileSync(FILE, JSON.stringify({ engine: ENGINE_VERSION, hard, grow, track }) + '\n')
} else parentPort!.on('message', (j: Job) => parentPort!.postMessage([j, work(j)]))
