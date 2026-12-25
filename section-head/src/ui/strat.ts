import { cells, effect, fresh, pickCause, SEEN, thick, thin, tripped, YearRun, yearSpec, worldOf, causeOf, habits, YRUNS, YSEED, type Num, type Outcomes, type Play } from '../coach/strategy'
import type { Q } from '../content/problems'
import { MOVES, problem, PROBLEMS } from '../content/problems'
import type { Row } from '../engine/compare'
import raw from '../content/outcomes.json'
import { pool } from './lab'
export const OUT = raw as unknown as Outcomes
export interface Logged { pid: string; cid: string; named: string | null; ok: (boolean | null)[] }
export interface Work { title: string; a: string[]; by: string }
export const blankWork = (): Work => ({ title: '', a: ['', '', '', '', ''], by: '' })
export type Tab = 'result' | 'grid' | 'best' | 'work'
/** A year of strategy. Only the choices are kept; every number is worked out again from them. */
export class Strat {
  play: Play | null = null; book: string | null = null; tab: Tab = 'result'; log: Logged[] = []; work = blankWork(); you: Num[] = []; none: Num[] = []; own: Row[] = []; busy = false
  private a: YearRun | null = null; private b: YearRun | null = null; private off: (() => void) | null = null
  constructor(private bump: () => void, private say: (m: string) => void, private keep: () => void) {}
  get state() { return { play: this.play, log: this.log.slice(-60), work: this.work } }
  /** What was kept may be old or damaged, so only known cases and moves are read back. */
  read(j: any) {
    try { const w = j?.work; if (w && Array.isArray(w.a)) this.work = { title: String(w.title ?? ''), a: [0, 1, 2, 3, 4].map(i => String(w.a[i] ?? '')), by: String(w.by ?? '') }; const known = (L: any): string[] => Array.isArray(L) ? L.filter(i => MOVES.some(m => m.id === i)).slice(0, 3) : []
      this.log = Array.isArray(j?.log) ? j.log.filter((x: any) => PROBLEMS.some(p => p.id === x?.pid && p.causes.some(c => c.id === x.cid)) && Array.isArray(x.ok)) : []
      const p = j?.play, P = PROBLEMS.find(x => x.id === p?.pid); if (P && P.causes.some(c => c.id === p.cid) && ['why', 'plan', 'call', 'year', 'end'].includes(p.step)) { this.play = { ...fresh(p.pid, p.cid, Number(p.n) || 0), ...p, asked: (p.asked ?? []).filter((q: Q) => P.asks.includes(q)).slice(0, 2), draft: known(p.draft), year: (p.year ?? []).map(known).slice(0, 4) }; this.stale = true } } catch { this.play = null }
  }
  private stale = false
  /** After a reload the year is played again from the choices, the first time it is needed. */
  wake() { if (!this.stale) return; this.stale = false; this.busy = true; setTimeout(() => { this.busy = false; if (this.play) this.replay(); this.bump() }, 30) }
  private replay() { const p = this.play!; this.you = []; this.none = []; this.own = []; this.a = this.b = null; if (p.step !== 'year' && p.step !== 'end') return; this.open(); const n = Math.min(4, p.year.length); p.done = n; for (let q = 0; q < n; q++) { this.a!.step(p.year[q]); this.b!.step([]) } this.you = this.a!.out; this.none = this.b!.out; if (p.step === 'end') this.test() }
  private open() { const p = this.play!, c = worldOf(causeOf(p)), s = YSEED + (p.n % YRUNS); this.a = new YearRun(c, s); this.b = new YearRun(c, s) }
  start(pid: string) { this.off?.(); this.stale = false; this.play = fresh(pid, pickCause(problem(pid), this.round(pid)), this.log.length); this.book = null; this.own = []; this.you = []; this.none = []; this.go('why') }
  /** The reasons already met since the last full round of three. */
  round(pid: string) { let S: string[] = []; for (const x of this.log) if (x.pid === pid && !S.includes(x.cid)) { S = [...S, x.cid]; if (S.length === 3) S = [] } return S }
  met(pid: string) { return new Set(this.log.filter(x => x.pid === pid).map(x => x.cid)).size }
  /** The same section again, from the same start, with other moves. */
  again() { const p = this.play!; this.off?.(); this.play = { ...fresh(p.pid, p.cid, p.n), asked: [causeOf(p).tell], named: p.cid }; this.own = []; this.you = []; this.none = []; this.go('plan') }
  go(step: Play['step']) { const p = this.play!; p.step = step; this.tab = 'result'; this.keep(); this.bump(); this.top() }
  private top() { document.querySelector('main')?.scrollTo(0, 0); setTimeout(() => document.querySelector<HTMLElement>('.strat h1')?.focus({ preventScroll: true })) }
  leave() { this.off?.(); this.play = null; this.book = null; this.keep(); this.bump(); this.top() }
  show(pid: string | null, tab: Tab = 'grid') { this.book = pid; this.tab = tab; this.bump(); this.top() }
  turn(tab: Tab) { this.tab = tab; this.bump() }
  set(x: Partial<Play>) { Object.assign(this.play!, x); this.keep(); this.bump() }
  ask(q: Q) { const p = this.play!; if (p.asked.length < 2 && !p.asked.includes(q)) this.set({ asked: [...p.asked, q] }) }
  toggle(id: string) { const p = this.play!, D = p.draft; if (!D.includes(id) && D.length >= 3) return this.say('Three moves at most. Take one out first.'); this.set({ draft: D.includes(id) ? D.filter(x => x !== id) : [...D, id] }) }
  begin() { const p = this.play!; p.year = []; p.done = 0; this.open(); this.go('year'); this.quarter() }
  /** Runs one quarter of the player's year, and the same quarter with nothing changed. */
  quarter() { const p = this.play!; if (this.busy || p.done >= 4) return; if (!this.a) this.replay(); this.busy = true; this.bump(); setTimeout(() => { if (this.play !== p) { this.busy = false; return } p.year = [...p.year, [...p.draft]]; this.a!.step(p.draft); this.b!.step([]); this.you = this.a!.out; this.none = this.b!.out; p.done = p.year.length; this.busy = false; this.keep(); this.bump(); this.top() }, 30) }
  finish() { this.go('end'); this.test() }
  private test() { const p = this.play!; this.off?.(); this.own = []; this.off = pool(yearSpec(causeOf(p), p.year), (r, done) => { if (this.play !== p) return; this.own = r.map(x => x[0]); if (done && !p.logged) { p.logged = true; this.log.push({ pid: p.pid, cid: p.cid, named: p.named, ok: this.habits.map(h => h.ok) }); this.keep() } this.bump() }, m => this.say('This year could not be compared: ' + m)) }
  get ready() { return this.own.length === YRUNS }
  get trip() { return !!this.play && tripped(this.play, this.you, this.none) }
  /** Twelve versions: nothing changed, the player's year, the moves that fit, the tempting one. */
  get rows(): Row[][] { const Y = OUT.causes[this.play!.cid].year; return this.own.map((r, i) => [thick(Y[i][0]), thick(thin(r)), thick(Y[i][1]), thick(Y[i][2])]) }
  get cells() { return cells(this.rows, ['none', 'you', 'plan', 'tempting']) }
  get habits() { return habits(this.play!, this.trip, id => { const p = this.play!, k = problem(p.pid).key, v = OUT.causes[p.cid].v, e = v[id]?.[k] ? effect(k, v.none[k]![0], v[id][k]!, OUT.n) : 'none'; return e === 'much' || e === 'some' }, this.ready ? { cells: this.cells, n: YRUNS } : undefined) }
}
export { SEEN }
