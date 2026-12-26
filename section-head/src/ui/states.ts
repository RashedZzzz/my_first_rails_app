import { GSEED, HALVES, midHalf, type GrowData, type Half, type Path } from '../coach/grow'
import type { HardData } from '../coach/hard'
import type { Job } from '../coach/jobs'
import { middle, TRUNS, TSEED, USUAL, WAYS, type Line, type Shot, type TrackData, type WayId, type World } from '../coach/track'
import { HABITS, SELF, type HabitId } from '../content/grow'
import { CALLS } from '../content/hard'
import raw from '../content/results.json'
import { crew } from './lab'
export const RES = raw as unknown as { engine: string; hard: HardData; grow: GrowData; track: TrackData }
const top = (sel: string) => { document.querySelector('main')?.scrollTo(0, 0); setTimeout(() => document.querySelector<HTMLElement>(sel + ' h1')?.focus({ preventScroll: true })) }
type Say = (m: string) => void
/** One hard decision at a time. The results were worked out in advance. */
export class HardCalls {
  id: string | null = null; at = 0; pick: string | null = null; shown = false; log: Record<string, string> = {}
  constructor(private keep: () => void) {}
  get call() { return CALLS.find(c => c.id === this.id)! } get sit() { return this.call.situations[this.at] } get cells() { return RES.hard.cells[this.id!][this.sit.id] }
  get state() { return { id: this.id, at: this.at, pick: this.pick, shown: this.shown, log: this.log } }
  read(j: any) { this.log = {}; for (const c of CALLS) for (const s of c.situations) { const a = j?.log?.[c.id + '.' + s.id]; if (c.answers.some(x => x.id === a)) this.log[c.id + '.' + s.id] = a } const c = CALLS.find(x => x.id === j?.id); if (!c || !c.situations[j.at]) return; this.id = c.id; this.at = +j.at; this.pick = c.answers.some(a => a.id === j.pick) ? j.pick : null; this.shown = !!j.shown && !!this.pick }
  met(id: string) { return CALLS.find(c => c.id === id)!.situations.filter(s => this.log[id + '.' + s.id]).length }
  private to() { this.keep(); top('.strat') }
  /** Opens the first situation the player has not met yet. */
  open(id: string) { this.id = id; const L = this.call.situations, i = L.findIndex(s => !this.log[id + '.' + s.id]); this.at = i < 0 ? 0 : i; this.pick = null; this.shown = false; this.to() }
  choose(a: string) { if (this.shown) return; this.pick = a; this.keep() }
  answer() { if (!this.pick) return; this.shown = true; this.log[this.id + '.' + this.sit.id] = this.pick; this.to() }
  retry() { this.pick = null; this.shown = false; this.to() }
  next() { this.at = (this.at + 1) % this.call.situations.length; this.retry() }
  leave() { this.id = null; this.pick = null; this.shown = false; this.to() }
}
export type TrackTab = 'ways' | 'why' | 'good' | 'report'
/** Following many projects. Stored results show at once; other settings are played live. */
export class Follow {
  tab: TrackTab = 'ways'; w: World = { ...USUAL }; way: WayId = 'mix'; real = false; lines: Partial<Record<WayId, Line>> = {}; shots: Partial<Record<WayId, Shot>> = {}; busy = false; n = 0; private off: (() => void) | null = null; private wait: any; private sig = ''
  constructor(private bump: () => void, private say: Say, private keep: () => void) {}
  get state() { return { w: this.w, way: this.way, tab: this.tab } }
  read(j: any) { const f = (x: any, lo: number, hi: number, d: number) => typeof x === 'number' && x >= lo && x <= hi ? x : d; this.w = { n: Math.round(f(j?.w?.n, 10, 60, USUAL.n)), log: f(j?.w?.log, .1, 1, USUAL.log), say: f(j?.w?.say, 0, 1, USUAL.say) }; if (WAYS.includes(j?.way)) this.way = j.way; if (['ways', 'why', 'good', 'report'].includes(j?.tab)) this.tab = j.tab }
  open() { if (this.sig !== JSON.stringify(this.w)) this.go() }
  turn(t: TrackTab) { this.tab = t; this.keep(); top('.track') }
  set(w: Partial<World>) { this.w = { ...this.w, ...w }; this.keep(); this.go() }
  look(way: WayId) { this.way = way; this.keep() }
  see(real: boolean) { this.real = real; this.bump() }
  get stored(): Record<WayId, Line> | null { return this.w.log === USUAL.log && this.w.say === USUAL.say ? RES.track.sizes[this.w.n] ?? null : null }
  /** The newest settings win. An older run stops as soon as a slider moves. */
  private go() {
    clearTimeout(this.wait); this.off?.(); this.sig = JSON.stringify(this.w); this.busy = true; const S = this.stored; if (S) { this.lines = S; this.n = TRUNS } this.bump()
    this.wait = setTimeout(() => {
      const w = { ...this.w }, seeds = S ? 1 : TRUNS, jobs: (Job & { k: 'track' })[] = Array.from({ length: seeds }, (_, i) => WAYS.map(way => ({ k: 'track' as const, way, w, seed: TSEED + i, shot: i === 0 }))).flat(), got: Partial<Record<WayId, Line[]>> = {}, shots: Partial<Record<WayId, Shot>> = {}; let n = 0
      this.off = crew(jobs, (i, r) => { const k = jobs[i].way; (got[k] ??= []).push(r.line); if (r.shot) shots[k] = r.shot; n++; if (!S && n % 15 === 0) this.bump(); if (WAYS.every(x => shots[x])) this.shots = shots; if (!S) this.done = n / jobs.length }, () => { if (!S) { this.lines = Object.fromEntries(WAYS.map(k => [k, middle(got[k]!)])); this.n = seeds } this.shots = shots; this.busy = false; this.bump() }, m => { this.busy = false; this.say('This could not be played: ' + m) })
    }, S ? 0 : 220)
  }
  done = 0
}
export type GrowTab = 'stages' | 'self' | 'play' | 'paths'
export const GN = 6
/** Growing a section, half a year at a time. Only the choices are kept; the numbers are worked out again from them. */
export class Grower {
  tab: GrowTab = 'stages'; stage = 0; ans: (number | null)[] = SELF.map(() => null); have: HabitId[] = []; path: Path = []; draft: HabitId[] = []; out: Half[] = []; busy = false; look = 'fast'; private off: (() => void) | null = null; private stale = false
  constructor(private bump: () => void, private say: Say, private keep: () => void) {}
  get state() { return { tab: this.tab, ans: this.ans, have: this.have, path: this.path, draft: this.draft } }
  read(j: any) {
    const known = (L: any): HabitId[] => Array.isArray(L) ? [...new Set(L)].filter((x): x is HabitId => HABITS.some(h => h.id === x)) : []
    if (['stages', 'self', 'play', 'paths'].includes(j?.tab)) this.tab = j.tab; if (Array.isArray(j?.ans)) this.ans = SELF.map((_, i) => [0, 1, 2, 3].includes(j.ans[i]) ? j.ans[i] : null); this.have = known(j?.have); const seen = new Set<HabitId>(this.have); this.path = Array.isArray(j?.path) ? j.path.slice(0, HALVES).map((x: any) => known(x).filter(h => !seen.has(h) && !!seen.add(h))) : []; this.draft = known(j?.draft).filter(h => !seen.has(h)); this.stale = this.path.length > 0
  }
  open() { if (this.stale) { this.stale = false; this.go() } }
  turn(t: GrowTab) { this.tab = t; this.keep(); top('.grow') }
  pick(i: number) { this.stage = i; this.bump() }
  show(id: string) { this.look = id; this.bump() }
  set(i: number, v: number) { this.ans = this.ans.map((x, j) => j === i ? v : x); this.keep() }
  clear() { this.ans = SELF.map(() => null); this.keep() }
  /** Starts again, with the habits the player says the section already has. */
  start(have: HabitId[] = []) { this.off?.(); this.busy = false; this.have = have; this.path = []; this.draft = []; this.out = []; this.turn('play') }
  toggle(h: HabitId) { this.draft = this.draft.includes(h) ? this.draft.filter(x => x !== h) : [...this.draft, h]; this.keep() }
  run() { if (this.busy || this.path.length >= HALVES) return; this.path = [...this.path, this.draft]; this.draft = []; this.keep(); this.go() }
  back() { if (this.busy || !this.path.length) return; this.draft = this.path.at(-1)!; this.path = this.path.slice(0, -1); this.out = this.out.slice(0, this.path.length); this.keep() }
  private go() {
    this.off?.(); this.busy = true; this.bump(); const R: Half[][] = [], jobs: Job[] = Array.from({ length: GN }, (_, i) => ({ k: 'grow', path: this.path, have: this.have, seed: GSEED + i, halves: this.path.length }))
    this.off = crew(jobs, (_, r) => { R.push(r) }, () => { this.out = midHalf(R); this.busy = false; this.bump() }, m => { this.busy = false; this.say('This half-year could not be played: ' + m) })
  }
}
