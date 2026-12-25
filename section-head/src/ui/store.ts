import { useSyncExternalStore } from 'react'
import { addWorkdays, clampWork, DAY, fmtShort, START } from '../engine/calendar'
import { baseConfig, thursdayConfig } from '../engine/config'
import { Sim } from '../engine/engine'
import type { Action, Config, Pid, Timed } from '../engine/types'
import type { RunSpec, Row } from '../engine/compare'
import { summarise } from '../engine/compare'
import { flags, visibleLog } from '../engine/view'
import { buildConfig, SCENARIOS, type Level, type Opt, type Scenario, type Tag } from '../content/scenarios'
import type { Exp } from '../reports/docs'
import { debriefOf, paths, type Path } from '../coach/episode'
import { delSave, getSave, listSaves, makeSave, migrate, putSave, type Save } from '../persistence/db'
import Worker_ from '../engine/worker?worker&inline'
export type Mode = 'current' | 'sandbox' | 'experiments' | 'career' | 'crisis' | 'learning' | 'consulting'
export const MODES: { id: Mode; name: string; about: string }[] = [
  { id: 'learning', name: 'Learning', about: 'Hints before you decide. Try again freely.' }, { id: 'current', name: 'Current state', about: 'Explore the starting section. It cannot be edited.' }, { id: 'sandbox', name: 'Sandbox', about: 'Change anything. Rewind and branch.' }, { id: 'experiments', name: 'Experiments', about: 'Compare choices on matched runs.' }, { id: 'career', name: 'Career', about: 'One continuous section, over months or years.' }, { id: 'crisis', name: 'Crisis', about: 'One challenge. Decisions are final until the debrief.' }, { id: 'consulting', name: 'Consulting', about: 'Find the cause, then build a plan.' },
]
export type ViewId = 'floor' | 'workflow' | 'lenses' | 'experiments' | 'scenarios' | 'library' | 'reports' | 'consulting' | 'saves' | 'settings'
export type Sel = { k: 'case'; id: string; task?: string } | { k: 'person'; id: string } | { k: 'station'; id: string } | { k: 'team'; id: Pid } | { k: 'intake' } | { k: 'talk'; who?: string; caseId?: string } | { k: 'event'; id: number } | { k: 'move'; person: string; to: Pid } | null
export interface Episode { s: Scenario; level: Level; asked: string[]; chosen: Opt[]; stage: 'brief' | 'running' | 'debrief'; start: number; hint: number; recovered: boolean; career?: boolean; base: Timed[] }
export interface Chat { me: string; them: string; tip: string; t: number; caseId?: string }
type Key = 'current' | 'sandbox' | 'career' | 'episode'
interface Run { sim: Sim; name: string; parent?: string; since?: number }
export const MINS: Partial<Record<Action['type'], number>> = { inquire: 15, status: 15, assign: 10, warn: 15, escalate: 20, addDev: 15, renegotiate: 30, talk: 10, request: 20, scope: 30, priority: 15, promise: 5 }
export const HORIZONS = [['1 day', 1], ['1 week', 7], ['Sprint', 14], ['1 month', 30], ['1 quarter', 91], ['6 months', 182], ['1 year', 365], ['3 years', 1095]] as [string, number][]
export const SPEEDS = [['1 h/s', 60], ['4 h/s', 240], ['1 day/s', 1440], ['1 week/s', 10080]] as [string, number][]
const LS = 'section-head-settings'
class Game {
  v = 0; private subs = new Set<() => void>(); mode: Mode = 'learning'; view: ViewId = 'floor'; sel: Sel = null; drawer = true; timeline = true; playing = false; speed = 1; horizon = 1; sprint = 14
  runs: Record<Key, Run>; ep: Episode | null = null; exp: Exp | null = null; expBusy: { done: number; n: number } | null = null; debrief: ReturnType<typeof debriefOf> | null = null; paths: Path[] = []; tested?: string; toast: string | null = null; truth = false; saves: Save[] = []; custom: Scenario[] = []; filter: { team?: Pid; q?: string } = {}
  basket: { name: string; actions: Action[] }[] = [{ name: 'Option A', actions: [] }]; set = { tour: true, quiet: false, still: false, zoom: 1, stop: true, rail: null as boolean | null }; known = false; cmd = false; improve = ''; bottleneck: unknown = null; cmdText = ''; chats: Record<string, Chat[]> = {}; learn: Partial<Record<Tag, { met: number; miss: number }>> = {}; diaries: { title: string; when: number; verdict: string }[] = []; private timer: any = null; private worker: Worker | null = null; 
  constructor() {
    this.runs = { current: { sim: new Sim(baseConfig(), 7), name: 'Baseline' }, sandbox: { sim: new Sim(baseConfig(), 7), name: 'Main' }, career: { sim: new Sim(baseConfig(), 21), name: 'Career' }, episode: { sim: new Sim(thursdayConfig(), 1), name: SCENARIOS[0].title } }
    this.ep = this.newEp(SCENARIOS[0], 'standard')
  }
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  bump() { this.v++; this.subs.forEach(f => f()) }
  say(m: string) { this.toast = m; this.bump(); const x = m; setTimeout(() => { if (this.toast === x) { this.toast = null; this.bump() } }, 5200) }
  get key(): Key { return this.mode === 'current' ? 'current' : this.mode === 'career' ? 'career' : this.mode === 'learning' || this.mode === 'crisis' ? 'episode' : 'sandbox' }
  get run() { return this.runs[this.key] } get sim() { return this.run.sim }
  /** Decisions are final and hidden facts stay hidden until the debrief. */
  get locked() { return this.mode === 'crisis' && !!this.ep && this.ep.stage !== 'debrief' }
  get reveal() { if (this.locked) return false; if (this.key === 'episode') return this.ep?.stage === 'debrief'; return this.truth && this.key !== 'career' }
  get canEdit() { return this.mode !== 'current' }
  private newEp(s: Scenario, level: Level, career = false): Episode { return { s, level, asked: [], chosen: [], stage: 'brief', start: this.runs.career && career ? this.runs.career.sim.s.t : START, hint: 0, recovered: false, career, base: [] } }
  // ---- load and save
  async init() {
    try { const j = JSON.parse(localStorage.getItem(LS) ?? '{}'); Object.assign(this.set, j.set ?? {}); this.learn = j.learn ?? {}; if (MODES.some(m => m.id === j.mode)) this.mode = j.mode } catch { /* first run */ }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.set.still = true
    try { for (const k of ['sandbox', 'career', 'episode'] as Key[]) { const x = await getSave('auto-' + k); if (!x) continue; const m = migrate(x), e = m.extra; if (k === 'episode' && !e?.sid) continue; if (k === 'career') this.diaries = e?.diaries ?? []; this.runs[k] = { sim: this.load(m), name: m.name, parent: m.parent }; if (k === 'episode') { const s = SCENARIOS.find(q => q.id === e.sid); if (s) { this.ep = { s, level: e.level, asked: e.asked, chosen: e.chosen.map((c: string) => [...s.options, s.recovery].find(o => o.id === c)!).filter(Boolean), stage: e.stage, start: START, hint: e.hint, recovered: e.recovered, base: [] }; this.chats = e.chats ?? {}; if (e.stage === 'debrief') this.review() } } } if (this.mode === 'crisis' && (await getSave('auto-episode'))?.extra?.mode !== 'crisis') { this.ep = null; this.view = 'scenarios' } const c = await getSave('custom'); if (c?.extra) this.custom = c.extra; await this.refresh() } catch { this.say('Saving is not available in this browser window. You can still play.') }
    this.bump()
  }
  load(m: Save) { return new Sim(m.cfg, m.seed, m.decisions).runTo(m.t) }
  remember() { try { localStorage.setItem(LS, JSON.stringify({ set: this.set, learn: this.learn, mode: this.mode })) } catch { /* private window */ } }
  keep() { this.remember(); this.bump() }
  async refresh() { this.saves = (await listSaves()).filter(s => !s.id.startsWith('auto-') && s.id !== 'custom'); this.bump() }
  async auto() { const k = this.key, r = this.run; this.remember(); if (k === 'current') return; const e = this.ep; try { await putSave(makeSave({ id: 'auto-' + k, name: r.name, kind: k === 'career' ? 'career' : 'sandbox', parent: r.parent, cfg: r.sim.cfg, seed: r.sim.seed, decisions: r.sim.decisions, t: r.sim.s.t, extra: k === 'episode' && e && !e.career && !e.s.custom ? { sid: e.s.id, level: e.level, asked: e.asked, chosen: e.chosen.map(c => c.id), stage: e.stage, hint: e.hint, recovered: e.recovered, mode: this.mode, chats: this.chats } : { diaries: k === 'career' ? this.diaries : undefined } })) } catch { /* private window */ } }
  async save(name: string, kind: Save['kind'] = 'sandbox') { const r = this.run; await putSave(makeSave({ id: 'S' + Date.now().toString(36) + Math.floor(performance.now() % 1000), name, kind, parent: r.parent, effective: r.sim.s.t, cfg: r.sim.cfg, seed: r.sim.seed, decisions: r.sim.decisions, t: r.sim.s.t })); await this.refresh(); this.say(`Saved “${name}”.`) }
  async open(s: Save) { if (this.locked) return this.say('Finish the challenge first.'); this.pause(); const k: Key = s.kind === 'career' ? 'career' : 'sandbox'; this.runs[k] = { sim: this.load(migrate(s)), name: s.name, parent: s.parent }; this.mode = k; this.view = 'floor'; this.sel = null; this.say(`Opened “${s.name}”.`) }
  async remove(id: string) { await delSave(id); await this.refresh() }
  async saveCustom(s: Scenario) { this.custom = [...this.custom.filter(x => x.id !== s.id), s]; try { await putSave(makeSave({ id: 'custom', name: 'custom', kind: 'sandbox', cfg: baseConfig(), seed: 1, decisions: [], t: START, extra: this.custom })) } catch { /* ignore */ } this.bump() }
  /** Freeze the current run as a snapshot, then continue on a new line. */
  async branch(name: string) { if (this.locked) return this.say('Branches open after the debrief.'); if (this.mode === 'current') { this.runs.sandbox = { sim: this.clone(this.runs.current.sim), name, parent: 'Baseline', since: this.runs.current.sim.s.t }; this.mode = 'sandbox'; this.say(`“${name}” started from the baseline. The baseline has not changed.`); void this.auto(); return } const r = this.run, old = r.name; try { await putSave(makeSave({ id: 'B' + Date.now().toString(36), name: `${old} · snapshot ${fmtShort(r.sim.s.t)}`, kind: 'branch', parent: r.parent, effective: r.sim.s.t, cfg: r.sim.cfg, seed: r.sim.seed, decisions: r.sim.decisions, t: r.sim.s.t })); await this.refresh() } catch { /* ignore */ } this.run.name = name; this.run.parent = old; this.run.since = r.sim.s.t; this.say(`Now on “${name}”. “${old}” is kept as a snapshot.`); void this.auto() }
  clone(s: Sim, dec: Timed[] = s.decisions, t = s.s.t) { return new Sim(s.cfg, s.seed, dec).runTo(t) }
  // ---- moving around
  setMode(m: Mode) {
    if (this.locked && m !== 'crisis') return this.say('Finish the challenge first. You can pause to read at any time.'); this.pause(); const was = this.mode; if (this.ep?.career || (m === 'crisis' && was !== m)) this.ep = null; this.mode = m; this.sel = null
    if (m === 'learning' || m === 'crisis') { if (!this.ep || was !== m) { this.view = 'scenarios' } else this.view = 'floor' } else this.view = m === 'experiments' ? 'experiments' : m === 'consulting' ? 'consulting' : 'floor'; this.keep()
  }
  go(v: ViewId) { this.view = v; this.bump() }
  select(s: Sel) { this.sel = s; this.drawer = true; this.bump() }
  // ---- time
  private step1(to: number) { const s = this.sim, f0 = flags(s, this.reveal).filter(f => f.level === 'risk').length; s.runTo(to); this.afterTime(f0) }
  private afterTime(f0: number) {
    const s = this.sim, f1 = flags(s, this.reveal).filter(f => f.level === 'risk').length; if (this.set.stop && f1 > Math.max(f0, 0) && this.playing) { this.pause(); this.say('Paused: something new needs a decision.') }
    const e = this.ep; if (e && (this.key === 'episode' || e.career) && e.stage === 'running') { const c = s.cfg.focal || e.career ? s.s.cases[s.s.focal ?? ''] : undefined, fin = c && e.s.kind !== 'study' ? c.demoReadyAt ?? c.verifiedAt : undefined; if ((fin && s.s.t >= fin) || s.s.t >= e.start + e.s.days * DAY) this.finish() }
  }
  play() { if (this.playing) return this.pause(); this.playing = true; let last = performance.now(); this.timer = setInterval(() => { const n = performance.now(), dt = Math.min(.25, (n - last) / 1000); last = n; const s = this.sim, end = START + 1095 * DAY; let to = s.s.t + SPEEDS[this.speed][1] * dt; const c = s.cfg.cal, d = clampWork(c, to); if (d > to && this.speed < 2) to = d; if (to >= end) { to = end; this.pause() } this.step1(Math.floor(to)); this.bump() }, 100); this.bump() }
  pause() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.playing) { this.playing = false; void this.auto() } this.bump() }
  step() { this.pause(); const s = this.sim, n = visibleLog(s, this.reveal).length; for (let i = 0; i < 4000; i++) { const p = s.peek(); if (p === Infinity || p > START + 1095 * DAY) break; this.step1(p); if (visibleLog(s, this.reveal).length > n) break } void this.auto(); this.bump() }
  jump(days: number) { this.pause(); const s = this.sim; this.step1(Math.min(START + 1095 * DAY, s.s.t + days * DAY)); void this.auto(); this.bump() }
  /** Run until a new decision appears or the chosen period ends. */
  runHorizon(untilDecision: boolean) { this.pause(); const s = this.sim, name = HORIZONS[this.horizon][0], end = Math.min(START + 1095 * DAY, s.s.t + (name === 'Sprint' ? this.sprint : HORIZONS[this.horizon][1]) * DAY); const seen = new Set(flags(s, this.reveal).map(f => f.title)); if (!untilDecision) this.step1(end); else while (s.s.t < end) { this.step1(Math.min(end, clampWork(s.cfg.cal, s.s.t + 1) > s.s.t + 1 ? clampWork(s.cfg.cal, s.s.t + 1) : s.s.t + 60)); if (flags(s, this.reveal).some(f => f.level === 'risk' && !seen.has(f.title))) { this.say('Stopped: something new needs a decision.'); break } if (this.ep?.stage === 'debrief') break } void this.auto(); this.bump() }
  // ---- decisions
  decide(actions: Action[], note?: string) {
    if (!this.canEdit) return this.say('The baseline cannot be edited. Start a branch to try this.'); const s = this.sim; let m = 0; for (const a of actions) { s.decide(a); m += a.type === 'inquire' && a.via === 'walkthrough' ? 30 : MINS[a.type] ?? 0 }
    if (m) s.runTo(clampWork(s.cfg.cal, s.s.t) === s.s.t ? s.s.t + m : s.s.t); if (note) this.say(note); void this.auto(); this.bump()
  }
  schedule(actions: Action[], when: number, note: string) { const s = this.sim; if (!this.canEdit) return this.say('The baseline cannot be edited. Start a branch to try this.'); if (when <= s.s.t) return this.decide(actions, note); this.run.sim = this.clone(s, [...s.decisions, ...actions.map(a => ({ t: when, a }))]); this.say(`${note} It starts ${fmtShort(when)}.`); void this.auto() }
  get canUndo() { return !this.locked && this.canEdit && this.mode !== 'career' && !(this.ep && this.key === 'episode' && this.ep.stage !== 'brief' && this.mode === 'crisis') && this.sim.decisions.length > 0 }
  undo() { if (!this.canUndo) return; const s = this.sim, L = s.decisions, t = L[L.length - 1].t; this.run.sim = this.clone(s, L.filter(d => d.t < t), Math.min(s.s.t, Math.max(START, t))); if (this.key === 'episode' && this.ep) { this.ep.chosen.pop(); if (!this.ep.chosen.length) this.ep.stage = 'brief' } this.say('Last decision undone.'); void this.auto() }
  rewind(t: number) { if (this.locked || this.mode === 'career') return this.say(this.mode === 'career' ? 'Career mode does not rewind.' : 'No rewind before the debrief.'); this.pause(); const s = this.sim; this.run.sim = this.clone(s, s.decisions.filter(d => d.t < t), Math.max(START, t)); if (this.key === 'episode' && this.ep) { this.ep.stage = 'brief'; this.ep.chosen = [] } void this.auto(); this.bump() }
  reset(cfg: Config = baseConfig(), seed = this.sim.seed) { this.pause(); this.run.sim = new Sim(cfg, seed); this.sel = null; void this.auto(); this.bump() }
  // ---- episodes
  startEpisode(s: Scenario, level: Level = 'standard', mode?: Mode) {
    if (this.locked) return this.say('Finish the current challenge first.'); this.pause()
    if (this.mode === 'career') { if (this.ep?.career && this.ep.stage !== 'debrief') return this.say('Finish the current episode first.'); const n = this.sim.s.order.length, id = 'FOC' + n, re = <T,>(x: T): T => JSON.parse(JSON.stringify(x).replaceAll('"FOC"', `"${id}"`)); const s2 = { ...s, options: re(s.options), recovery: re(s.recovery), setup: re(s.setup) }; this.ep = this.newEp(s2, level, true); if (s2.setup.length) { this.sim.s.focal = undefined; s2.setup.forEach(a => this.sim.decide(a)) } this.ep.base = [...this.sim.decisions]; this.chats = {}; this.view = 'floor'; this.sel = null; void this.auto(); return this.bump() }
    this.mode = mode ?? (this.mode === 'crisis' ? 'crisis' : 'learning'); this.runs.episode = { sim: new Sim(buildConfig(s, level), s.id === 'thursday' ? 1 : 11), name: s.title }; this.ep = this.newEp(s, level); this.view = 'floor'; this.sel = null; this.drawer = true; this.debrief = null; this.paths = []; this.chats = {}; void this.auto(); this.bump()
  }
  ask(id: string) { const e = this.ep!; if (e.asked.includes(id)) return; e.asked.push(id); const f = e.s.facts.find(f => f.id === id)!, foc = this.sim.s.focal; if (e.s.id === 'thursday' && id !== 'cal') this.decide([{ type: 'inquire', caseId: 'THU', via: f.ask.toLowerCase() }]); else this.decide([{ type: 'talk', to: 'lead', intent: 'evidence', caseId: foc, text: `You asked: ${f.ask}. Answer: ${f.text}`, delta: 0, why: 'Asked for evidence' }]); if (e.s.id === 'thursday' && this.mode === 'learning') this.bump() }
  /** Continue with the actions already taken directly on the work. */
  proceed() { if (this.ep) { this.ep.stage = 'running'; this.toOutcome() } }
  choose(o: Opt) { const e = this.ep!; e.chosen.push(o); if (o.id === e.s.recovery.id) e.recovered = true; e.stage = 'running'; this.decide(o.actions) }
  toOutcome() { const e = this.ep!; if (e.stage !== 'running') return; this.pause(); const s = this.sim, end = e.start + e.s.days * DAY; while (s.s.t < end && e.stage === 'running') this.step1(Math.min(end, s.s.t + (e.s.kind === 'study' ? 7 * DAY : 120))); if (e.stage === 'running') this.finish(); void this.auto(); this.bump() }
  review() { const e = this.ep!; const s = this.sim; this.paths = paths(s.cfg, s.seed, e.base, e.start, e.s, s.s.focal); this.debrief = debriefOf(s, e.s, e.chosen, e.asked, e.base, e.start, this.paths) }
  finish() { if (this.ep) { const e = this.ep; e.stage = 'debrief'; this.review(); const j = this.debrief!.judge; for (const t of j.met) { const x = (this.learn[t] ??= { met: 0, miss: 0 }); x.met++ } for (const t of j.missed) { const x = (this.learn[t] ??= { met: 0, miss: 0 }); x.miss++ } if (e.career) this.diaries.push({ title: e.s.title, when: this.sim.s.t, verdict: j.text }); if (this.timer) clearInterval(this.timer); this.timer = null; this.playing = false; this.sel = null; this.drawer = true; this.view = 'floor' } this.keep() }
  toSandbox() { this.pause(); if (this.ep?.career) { this.ep = null; this.sel = null; return this.bump() } this.mode = 'sandbox'; this.view = 'floor'; this.sel = null; this.keep() }
  // ---- repeated runs
  runMany(spec: RunSpec, title: string, keys?: any, after?: (rows: Row[][]) => void) {
    this.cancel(); const w = (this.worker = new Worker_()); this.expBusy = { done: 0, n: spec.n }; this.bump()
    w.onmessage = e => { const d = e.data; if (d.type === 'progress') { this.expBusy = { done: d.done, n: d.n }; this.bump() } else if (d.type === 'error') { this.expBusy = null; w.terminate(); this.say('This comparison could not run: ' + d.message) } else { this.expBusy = null; this.worker = null; w.terminate(); if (d.rows.length) { if (after) after(d.rows); else this.exp = { names: spec.variants.map(v => v.name), S: summarise(d.rows), rows: d.rows, n: d.rows.length, seed: spec.seed, days: spec.days, ms: d.ms, cancelled: d.cancelled, title, keys } } this.bump() } }
    w.postMessage({ cmd: 'run', spec })
  }
  cancel() { if (this.worker) this.worker.postMessage({ cmd: 'cancel' }) }
  nextWorkday(n = 1) { return addWorkdays(this.sim.cfg.cal, this.sim.s.t, n) }
}
export const game = new Game()
export const useGame = () => { useSyncExternalStore(game.sub, () => game.v); return game }
