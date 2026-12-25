/** Works out the result of every move under every cause and writes src/content/outcomes.json. Run it again after any change to the engine or the cases: npm run outcomes. Add ids to redo only some: npm run outcomes -- tight slots. With the word facts, only the evidence is redone. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { runPair, type Row } from '../src/engine/compare'
import { ENGINE_VERSION } from '../src/engine/types'
import { cells, HALF, halfYear, look, midFacts, thin, worldOf, yearSpec, YRUNS, type Facts, type Outcomes } from '../src/coach/strategy'
import { PROBLEMS, USUAL } from '../src/content/problems'
const C = PROBLEMS.flatMap(p => p.causes), N = 16, SEED = 300, FILE = 'src/content/outcomes.json'
if (isMainThread) {
  const ids = process.argv.slice(2), old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Outcomes : null, same = !!old && old.engine === ENGINE_VERSION && old.n === N, quick = same && ids[0] === 'facts' && C.every(c => old.causes[c.id]), todo = C.filter(c => !quick && (!ids.length || !same || ids.includes(c.id) || !old.causes[c.id]))
  const jobs = [...['usual', ...C.map(c => c.id)].flatMap(id => Array.from({ length: N }, (_, i) => [id, i, 'facts'])), ...todo.flatMap(c => [...Array.from({ length: N }, (_, i) => [c.id, i, 'half']), ...Array.from({ length: YRUNS }, (_, i) => [c.id, i, 'year'])])] as [string, number, string][], rows: Record<string, Row[][]> = {}, F: Record<string, Facts[]> = {}, Y: Record<string, (number | null)[][][]> = {}
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, () => new Promise<void>((ok, no) => { const w = new Worker(new URL(import.meta.url)); w.on('error', no); w.on('message', ([id, i, r, what]) => { if (what === 'facts') (F[id] ??= [])[i] = r; else if (what === 'half') (rows[id] ??= [])[i] = r; else (Y[id] ??= [])[i] = r; const j = jobs.shift(); if (j) w.postMessage(j); else void w.terminate().then(() => ok()) }); w.postMessage(jobs.shift()) })))
  const out: Outcomes = { engine: ENGINE_VERSION, n: N, seed: SEED, days: HALF, usual: midFacts(F.usual), causes: Object.fromEntries(C.map(c => [c.id, todo.includes(c) ? { facts: midFacts(F[c.id]), v: cells(rows[c.id], halfYear(c).map(v => v.name)), year: Y[c.id] } : { ...old!.causes[c.id], facts: midFacts(F[c.id]) }])) }
  writeFileSync(FILE, JSON.stringify(out) + '\n')
} else parentPort!.on('message', ([id, i, what]: [string, number, string]) => { const c = C.find(x => x.id === id)!; parentPort!.postMessage(what === 'facts' ? [id, i, look(c ?? { cfg: USUAL }, SEED + i), what] : what === 'year' ? [id, i, runPair(yearSpec(c), i).map(thin), what] : [id, i, runPair({ cfg: worldOf(c), seed: SEED, days: HALF, n: N, variants: halfYear(c) }, i), what]) })
