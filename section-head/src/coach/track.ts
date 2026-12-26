import { dayOf, dowOf, isWork, openAt, START, workMinutes } from '../engine/calendar'
import { baseConfig } from '../engine/config'
import { Sim } from '../engine/engine'
import { median, metrics } from '../engine/metrics'
import { draw } from '../engine/rng'
import { STEP, STEPS } from '../engine/process'
import type { Action, Case, Config, Pid } from '../engine/types'
/** Five ways to follow many projects, played on the same section. The simulation knows the truth. Each way only sees what it would see. */
export type WayId = 'mix' | 'report' | 'meet' | 'board' | 'rule'
export const STAGES = ['Design', 'Security and access', 'Build', 'Test', 'Approvals', 'Release'] as const
/** The habits that decide how well any way works. */
export interface World { n: number; log: number; say: number }
export const USUAL: World = { n: 34, log: .8, say: .3 }
export const WEEKS = 26, WARM = 4
const PIDS: Pid[] = ['wave', 'bridge', 'horizon', 'workshop'], SKILL = { wave: 'ai', bridge: 'power', horizon: 'web', workshop: 'web' } as const, AT = ['sdd', 'isrpdd', 'dev', 'dev', 'unit', 'uat', 'isrpprod', 'dev', 'cab', 'dev']
const EXTRA = 'Meter reading alerts,Pump service log,Tanker booking,Water quality notices,Staff safety cards,Spare parts lookup,Trench permit check,Call-back planner,Pressure reports,Tariff letter helper,Store count tool,Shift handover notes,Contractor passes,Site photo archive,Invoice matching,Valve history,Training register,Tool lending desk,Drainage requests,Energy use report,Visitor sign-in,Document finder,Fuel use tracker,New connection steps,Field notes agent,Complaint routing,Budget request form,Works calendar,Asset label printing,Night team roster,Lab result letters,Refund checks,Road closure map,Supplier contacts,Meeting room booking,Repair photo check,Reservoir levels,Key register'.split(',')
/** A section with this many open projects, where nobody watches the replies that come back. */
export function world(n: number): Config {
  const setup: Action[] = Array.from({ length: Math.max(0, n - 12) }, (_, i) => { const p = PIDS[i % 4]; return { type: 'inject', spec: { id: 'P' + String(i + 1).padStart(2, '0'), name: EXTRA[i % EXTRA.length], portfolio: p, ctype: i % 3 ? 'intermediate' : 'substantial', effortH: i % 3 ? 60 + (i * 17) % 60 : 300 + (i * 37) % 160, dueDays: 40 + (i * 23) % 90, stage: AT[i % AT.length], skill: SKILL[p], influence: .5, sponsor: 'Business unit' } } as Action })
  const c = baseConfig(); return { ...c, demand: [3, 6], notice: 20, slots: 3, isrpReturn: .35, otherReturn: .2, pullDays: 400, setup, policy: { ...c.policy, caseWip: n, meetings: [] } }
}
export interface Truth { id: string; name: string; stage: number; stuck: boolean; since?: number; due?: number; lead: string }
const LEADS: Record<Pid, string> = { wave: 'Layla', bridge: 'Omar', horizon: 'Hana', workshop: 'Yusuf' }
const isProject = (c: Case) => c.type === 'substantial' || c.type === 'intermediate'
/** Where every open project really is. Stuck means: work came back and nobody has picked up the reply. */
export function truth(sim: Sim): Truth[] {
  const s = sim.s; return s.order.map(i => s.cases[i]).filter(c => isProject(c) && c.status === 'active').map(c => {
    const T = c.tasks.map(i => s.tasks[i]).filter(t => t.version === c.version && t.status !== 'done' && t.status !== 'cancelled' && STEP[t.step]), first = STEPS.find(p => T.some(t => t.step === p.id)), b = s.blockers.find(b => b.caseId === c.id && b.discoveredAt === undefined)
    return { id: c.id, name: c.name, stage: first ? { prepare: 0, isrpdd: 1, access: 1, build: 2, test: 3, isrpprod: 4, parallel: 4, release: 5, handover: 5 }[first.station as 'prepare'] : 5, stuck: !!b, since: b?.occurred, due: c.due, lead: LEADS[c.portfolio] }
  })
}
/** What you last heard about one project. */
export interface News { stage: number; stuck: boolean; at: number }
/** Minutes each thing takes. All of these are assumptions, and all are shown on screen. */
export const COST = { mail: 3, visit: 15, visits: 3, write: 10, merge: 120, read: 45, item: 3, room: 6, move: 2, tidy: 15, glance: 10, check: 2, red: 10, review: 20, hear: 1 / 3, days: 3 }
export interface Day { t: number; right: number; n: number; stuck: number; seen: number }
/** One moment: the truth, what you believe, and where each project was a week earlier. */
export interface Shot { t: number; truth: Truth[]; news: Record<string, News>; was: Record<string, number> }
export interface Result { right: number; age: number; blind: number | null; you: number; team: number; lost: number; verified: number; open: number; late: number | null; days: Day[]; shot: Shot }
/** Plays half a year with one way of tracking. When you learn that something is stuck, you name an owner the same day. */
export function play(way: WayId, w: World, seed: number, shotAt = 13): Result {
  const cfg = world(w.n), cal = cfg.cal, sim = new Sim(cfg, seed, [], true), u = (what: string, id: string, d: number) => draw(seed, 'track-' + what, id, d), news: Record<string, News> = {}, last: Record<string, number> = {}, days: Day[] = [], hist: Record<number, Record<string, number>> = {}; let you = 0, team = 0, ages = 0, rows = 0, shot: Shot | null = null, sent: Truth[] | null = null, sentAt = 0
  const load = (min: number, who: 'leads' | 'all') => { if (min > 0) sim.decide({ type: 'load', minutes: min / (who === 'all' ? 30 : 5), who }) }
  const first = dayOf(START), end = first + (WARM + WEEKS) * 7, t0 = openAt(cal, first + WARM * 7)
  for (let d = first; d < end; d++) {
    if (!isWork(cal, d)) continue; const t = openAt(cal, d) + 420; sim.runTo(t); const T = truth(sim), dow = dowOf(d), learn = (x: Truth, stuck: boolean, at = t) => { news[x.id] = { stage: x.stage, stuck, at } }; let y = 0, m = 0, lead = 0
    if (d === first) T.forEach(x => learn(x, false))
    const act = (x: Truth) => { if (x.stuck) { sim.decide({ type: 'assign', caseId: x.id }); y += COST.red } }, moved = T.filter(x => last[x.id] !== undefined && last[x.id] !== x.stage || last[x.id] === undefined)
    // Today’s mix: some emails arrive, you ask about the three projects you have not heard about for longest, and the weekly report comes on Monday.
    if (way === 'mix') { for (const x of moved) if (u('mail', x.id, d) < COST.hear) { learn(x, false); y += COST.mail; m += COST.mail } for (const x of [...T].sort((a, b) => (news[a.id]?.at ?? 0) - (news[b.id]?.at ?? 0) || (a.id < b.id ? -1 : 1)).slice(0, COST.visits)) { learn(x, x.stuck); y += COST.visit; m += COST.visit; act(x) } }
    if (way === 'report' || way === 'mix') { if (dow === 3) { sent = T.map(x => ({ ...x, stuck: x.stuck && u('say', x.id, d) < w.say })); sentAt = t; lead += T.length * COST.write + COST.merge } if (dow === 0 && sent) { const now = new Map(T.map(x => [x.id, x])); for (const x of sent) { if ((news[x.id]?.at ?? 0) < sentAt) learn(x, x.stuck, sentAt); const r = now.get(x.id); if (x.stuck && r) act(r) } y += COST.read; sent = null } }
    if (way === 'meet' && dow === 0) { for (const x of T) { const s = x.stuck && u('say', x.id, d) < w.say; learn(x, s); if (s) act(x) } y += T.length * COST.item; lead += T.length * COST.item * (COST.room - 1) }
    if (way === 'board' || way === 'rule') {
      for (const x of moved) if (u('log', x.id, d) < w.log) { learn(x, false); m += COST.move }
      if (dow === 4) { for (const x of T) { const s = x.stuck && u('say', x.id, d) < w.say; learn(x, s); if (s && way === 'board') act(x) } lead += COST.tidy * 5 }
      if (way === 'board') y += COST.glance
      // One person looks after each waiting item and checks it every third working day. A missed check is caught at the next one.
      else { for (const x of T) if (x.stage === 1 || x.stage === 4 || x.stage === 0) { const k = [...x.id].reduce((a, c) => a + c.charCodeAt(0), 0); if ((dayNo(d) + k) % COST.days === 0) { m += COST.check; if (u('check', x.id, d) < w.log && x.stuck) { learn(x, true); act(x) } } } if (dow === 0) y += COST.review }
    }
    load(m, 'all'); load(lead, 'leads'); for (const x of T) last[x.id] = x.stage; hist[d] = { ...last }
    if (d < first + WARM * 7) continue
    you += y; team += m + lead; const R = T.filter(x => news[x.id]?.stage === x.stage && (!x.stuck || news[x.id].stuck)); days.push({ t, right: R.length, n: T.length, stuck: T.filter(x => x.stuck).length, seen: T.filter(x => x.stuck && news[x.id]?.stuck).length })
    for (const x of T) { ages += workMinutes(cal, news[x.id]?.at ?? START, t) / (cal.hours * 60); rows++ } if (!shot && d >= first + (WARM + shotAt) * 7 + 2) shot = { t, truth: T, news: structuredClone(news), was: hist[d - 7] ?? {} }
  }
  sim.runTo(openAt(cal, end)); const m = metrics(sim), B = sim.s.blockers.filter(b => b.occurred >= t0 && isProject(sim.s.cases[b.caseId])), wait = B.map(b => workMinutes(cal, b.occurred, b.discoveredAt ?? sim.s.t) / (cal.hours * 60)), sum = wait.reduce((a, b) => a + b, 0), N = days.reduce((a, x) => a + x.n, 0)
  return { right: days.reduce((a, x) => a + x.right, 0) / N, age: ages / rows, blind: B.length ? sum / B.length : null, you: you / 60 / WEEKS, team: team / 60 / WEEKS, lost: sum / WEEKS, verified: m.verified, open: N / days.length, late: m.attain, days, shot: shot! }
}
const dayNo = (d: number) => Math.floor(d / 7) * 5 + dowOf(d)
export const NUM = ['right', 'age', 'blind', 'you', 'team', 'lost', 'verified', 'open', 'late'] as const
export type NumKey = (typeof NUM)[number]
export type Line = Record<NumKey, number | null>
const DEC: Record<NumKey, number> = { right: 3, age: 1, blind: 1, you: 1, team: 1, lost: 1, verified: 0, open: 0, late: 2 }
export const middle = (R: Line[]): Line => Object.fromEntries(NUM.map(k => { const x = median(R.map(r => r[k]).filter((x): x is number => x !== null)); return [k, x === null ? null : +x.toFixed(DEC[k])] })) as Line
export const WAYS: WayId[] = ['mix', 'report', 'meet', 'board', 'rule'], SIZES = [10, 20, 34, 45, 60], TRUNS = 12, TSEED = 500
export interface TrackData { n: number; seed: number; sizes: Record<string, Record<WayId, Line>> }
const CAL = baseConfig().cal
/** Working days between two moments. */
export const wd = (a: number, b: number) => workMinutes(CAL, a, b) / (CAL.hours * 60)
/** One page instead of one line for each project: what to decide, what is stuck, what has gone quiet, what moved. The rest is only counted. */
export function parts(S: Shot) {
  const K = S.truth.filter(x => S.news[x.id]?.stuck).sort((a, b) => (a.due ?? 1e9) - (b.due ?? 1e9)), soon = (x: Truth) => x.due !== undefined && wd(S.t, x.due) <= 10, decide = K.filter(soon).slice(0, 3), stuck = K.filter(x => !decide.includes(x)), rest = S.truth.filter(x => !K.includes(x)), quiet = rest.filter(x => wd(S.news[x.id]?.at ?? 0, S.t) > 5), moved = rest.filter(x => !quiet.includes(x) && S.was[x.id] !== undefined && S.news[x.id].stage > S.was[x.id])
  return { decide, stuck, quiet, moved, rest: rest.length - quiet.length - moved.length }
}
