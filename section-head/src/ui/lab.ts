import type { Config, Policy } from '../engine/types'
import type { Row, RunSpec, Variant } from '../engine/compare'
import { PRESETS, rankSpec, readWorld, rulesOf, SHOCKS, variant, type World } from '../coach/dials'
import type { Sim } from '../engine/engine'
import type { Job } from '../coach/jobs'
import Worker_ from '../engine/worker?worker&inline'
/** Shares matched runs between a few background workers and reports as results arrive. Returns a way to stop. */
export function pool(spec: RunSpec, on: (rows: Row[][], done: boolean) => void, fail: (m: string) => void): () => void {
  const k = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1, spec.n)), out: (Row[] | undefined)[] = Array(spec.n), W: Worker[] = []; let left = k, dead = false
  const end = () => { dead = true; W.forEach(w => w.terminate()) }
  for (let j = 0; j < k; j++) { const w = new Worker_(); W.push(w); w.onmessage = e => { if (dead) return; const d = e.data; if (d.type === 'error') { end(); fail(d.message) } else if (d.type === 'rows') { for (const [i, r] of d.rows) out[i] = r; on(out.filter((x): x is Row[] => !!x), false) } else if (d.type === 'done' && !--left) { end(); on(out.filter((x): x is Row[] => !!x), true) } }; w.postMessage({ cmd: 'run', spec, live: true, at: Array.from({ length: spec.n }, (_, i) => i).filter(i => i % k === j) }) }
  return end
}
/** Shares separate jobs between a few background workers. Each result is handed over as it arrives. Returns a way to stop. */
export function crew(jobs: Job[], on: (i: number, r: any) => void, end: () => void, fail: (m: string) => void): () => void {
  const k = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1, jobs.length)), W: Worker[] = []; let left = k, dead = false; const stop = () => { dead = true; W.forEach(w => w.terminate()) }
  for (let j = 0; j < k; j++) { const w = new Worker_(); W.push(w); w.onmessage = e => { if (dead) return; const d = e.data; if (d.type === 'error') { stop(); fail(d.message) } else if (d.type === 'job') on(d.i, d.r); else if (d.type === 'done' && !--left) { stop(); end() } }; w.postMessage({ cmd: 'jobs', jobs: jobs.map((x, i) => [i, x]).filter((_, i) => i % k === j) }) }
  return stop
}
export interface Saved { name: string; w: World; shock: string | null }
const N = 24, DAYS = 84, SEED = 100
/** One quarter is one roll. This plays the rules in force today over many other quarters, next to the standard rules. */
export function luck(sim: Sim, on: (rows: Row[][], done: boolean) => void, fail: (m: string) => void) { const o = Lab.own(sim); return { any: Object.keys(o.rules).length > 0, off: pool({ cfg: o.cfg, seed: SEED, days: DAYS, n: N, variants: [variant('Standard rules', o.cfg, {}, readWorld(o.cfg, {})), variant('Your rules', o.cfg, o.rules, readWorld(o.cfg, o.rules))] }, on, fail) } }
/** The control room's state. "Today" is always the player's own section: its numbers and the rules in force. */
export class Lab {
  w!: World; shock: string | null = null; name = 'Today'; cfg!: Config; rules: Partial<Policy> = {}; today: Row[] = []; rows: Row[][] = []; busy = false; worlds: Saved[] = []
  rank: { rows: Row[][]; for: string; busy: boolean } | null = null; side: { rows: Row[][]; names: string[]; keys: string[]; busy: boolean } | null = null
  private sig = ''; private off: Record<string, (() => void) | undefined> = {}; private wait: any = null
  constructor(private bump: () => void, private say: (m: string) => void) {}
  /** The player's own numbers, without any scenario attached. */
  static own(sim: Sim) { return { cfg: { ...sim.cfg, fixture: 'none' as const, setup: [], scenario: undefined, focal: undefined }, rules: rulesOf(sim.s.policy) } }
  get now() { return readWorld(this.cfg, this.rules) }
  get key() { return JSON.stringify([this.w, this.shock]) }
  get plain() { return JSON.stringify(this.w) === JSON.stringify(this.now) && !this.shock }
  open(sim: Sim) { const o = Lab.own(sim), sig = JSON.stringify(o); if (sig === this.sig) return; this.sig = sig; this.cfg = o.cfg; this.rules = o.rules; this.w = this.now; this.shock = null; this.name = 'Today'; this.today = []; this.rows = []; this.rank = null; this.side = null; this.go() }
  private spec(V: Variant[], n = N): RunSpec { return { cfg: this.cfg, seed: SEED, days: DAYS, n, variants: V } }
  private job(id: string, spec: RunSpec, on: (r: Row[][], done: boolean) => void) { this.off[id]?.(); this.off[id] = pool(spec, (r, d) => { on(r, d); this.bump() }, m => { this.busy = false; this.say('This test could not run: ' + m) }) }
  /** Latest settings win: an older run is stopped as soon as a dial moves. */
  go() {
    clearTimeout(this.wait); this.busy = true; this.off.main?.(); this.wait = setTimeout(() => { const t = variant('Today', this.cfg, this.rules, this.now), m = variant('This world', this.cfg, this.rules, this.w, this.shock)
      if (this.today.length === N) { if (this.plain) { this.rows = this.today.map(r => [r, r]); this.busy = false; return this.bump() } this.job('main', this.spec([m]), (r, d) => { if (r.length < 6 && !d) return; if (d) { this.rows = r.map((x, i) => [this.today[i], x[0]]); this.busy = false } }) }
      else this.job('main', this.spec(this.plain ? [t] : [t, m]), (r, d) => { if (d) { this.today = r.map(x => x[0]); this.rows = r.map(x => [x[0], x[1] ?? x[0]]); this.busy = false } }) }, 130)
  }
  set<K extends keyof World>(k: K, v: World[K]) { this.w = { ...this.w, [k]: v }; this.name = this.plain ? 'Today' : 'Your world'; this.go(); this.bump() }
  use(name: string, w: World, shock: string | null = null) { this.w = { ...w }; this.shock = shock; this.name = name; this.go(); this.bump() }
  get list(): Saved[] { return [{ name: 'Today', w: this.now, shock: null }, ...PRESETS.map(p => ({ name: p.name, w: { ...this.now, ...p.w }, shock: null })), ...this.worlds] }
  surprise() { const L = SHOCKS.filter(s => s.id !== this.shock); this.shock = L[Math.floor(Math.random() * L.length)].id; if (this.name === 'Today') this.name = 'Your world'; this.go(); this.bump() }
  calm() { this.shock = null; if (this.plain) this.name = 'Today'; this.go(); this.bump() }
  matters() { const f = this.key; this.rank = { rows: [], for: f, busy: true }; this.bump(); this.job('rank', rankSpec(this.cfg, this.rules, this.w, SEED, DAYS, 16, this.shock), (r, d) => { this.rank = { rows: r, for: f, busy: !d } }) }
  compare() { const L = this.list, V = L.map(x => variant(x.name, this.cfg, this.rules, x.w, x.shock)); if (!L.some(x => JSON.stringify([x.w, x.shock]) === this.key)) { L.push({ name: this.name, w: this.w, shock: this.shock }); V.push(variant(this.name, this.cfg, this.rules, this.w, this.shock)) } const names = L.map(x => x.name), keys = L.map(x => JSON.stringify([x.w, x.shock])); this.side = { rows: [], names, keys, busy: true }; this.bump(); this.job('side', this.spec(V, 16), (r, d) => { this.side = { rows: r, names, keys, busy: !d } }) }
  save(name: string) { this.worlds = [...this.worlds.filter(x => x.name !== name), { name, w: { ...this.w }, shock: this.shock }].slice(-6); this.name = name; this.side = null; this.bump() }
  drop(name: string) { this.worlds = this.worlds.filter(x => x.name !== name); this.side = null; this.bump() }
}
