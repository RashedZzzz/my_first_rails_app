import { DAY, START, WEEK, workMinutes } from '../engine/calendar'
import { baseConfig } from '../engine/config'
import { LABEL, val, type Key, type Row, type RunSpec, type Variant } from '../engine/compare'
import { Sim } from '../engine/engine'
import { isDelivery, median, metrics } from '../engine/metrics'
import type { Action, Case, Config, Timed } from '../engine/types'
import { move, MOVES, movesFor, PROBLEMS, type Cause, type Problem, type Q } from '../content/problems'
/** One world for each cause. The same world is used for the evidence, the year and the comparisons. */
export const worldOf = (c: { cfg: Partial<Config> }): Config => ({ ...baseConfig(), ...structuredClone(c.cfg) })
export const HALF = 182, QDAYS = 91, YEAR = 364, SEEN: Key[] = ['attain', 'verified', 'fairLead', 'unfinished', 'urgentH', 'reworkH', 'plannedH', 'discDays']
/** A move is made at the start of a week. Agreements outside the section take longer. */
export const make = (ids: string[], t = START): Timed[] => ids.flatMap(id => { const m = move(id); return m.on.map(a => ({ t: t + (m.weeks ?? 0) * WEEK, a })) })
export const halfYear = (c: Cause): Variant[] => [{ name: 'none', decisions: [] }, ...movesFor(c).map(m => ({ name: m.id, decisions: make([m.id]) })), { name: 'plan', decisions: make(c.plan) }]
// ---------- evidence, measured in the simulated half-year before the decision
export interface Facts { wait: { review: number; approvals: number; release: number; leads: number; people: number; doing: number; start: number; items: number }; back: { first: number | null; rework: number; tests: number }; promise: { est: number | null; said: number | null; took: number | null }; flow: { in: number; out: number; open: number }; leads: { admin: number; devs: number }; urgent: { week: number; top: number; hours: number; fixing: number; wait: number | null; work: number | null; done: number | null }; room: { busy: number; rest: number } }
export function facts(sim: Sim, days = HALF): Facts {
  const s = sim.s, w = { review: 0, approvals: 0, release: 0, leads: 0, people: 0, doing: 0, start: 0, items: 0 }, D = s.order.map(i => s.cases[i]).filter(c => isDelivery(c) && c.status !== 'cancelled'), seg = (a: number | undefined, b: number | undefined) => a === undefined ? 0 : Math.max(0, (b ?? s.t) - Math.max(START, a)) / DAY
  for (const c of D) {
    w.start += seg(c.created, c.acceptedAt); if (c.acceptedAt !== undefined) w.items++
    for (const id of c.tasks) { const t = s.tasks[id]; if (t.status === 'cancelled') continue
      if (t.kind === 'gate') for (const r of t.recs) w[t.gate === 'isrpdd' || t.gate === 'isrpprod' ? 'review' : 'approvals'] += seg(r.submittedAt, r.decidedAt)
      else if (t.kind === 'slot') w.release += seg(t.readyAt, t.status === 'wait' ? undefined : t.slotAt ?? t.doneAt)
      else if (t.kind === 'work' && t.readyAt !== undefined) { w[t.role === 'sub' ? 'leads' : 'people'] += seg(t.readyAt, t.startAt ?? t.doneAt); if (t.startAt !== undefined) w.doing += seg(t.startAt, t.doneAt) } }
  }
  const m = metrics(sim), wk = days / 7, done = D.filter(c => c.acceptedAt !== undefined && c.acceptedAt >= START && c.dueOriginal !== undefined && c.type !== 'small'), fin = done.filter(c => c.verifiedAt), L = s.people.filter(p => p.role !== 'dev'), V = s.people.filter(p => p.role === 'dev'), adm = (P: typeof L) => { const a = P.reduce((x, p) => x + p.led.admin + p.led.meeting + p.led.prep, 0), n = P.reduce((x, p) => x + p.sched - p.led.leave, 0); return n ? a / n : 0 }
  const U = s.order.map(i => s.cases[i]).filter(c => c.urgent && c.created >= START), by: Record<string, number> = {}; U.forEach(c => { by[c.portfolio] = (by[c.portfolio] ?? 0) + 1 }); const dev = Object.values(m.devHours).reduce((a, b) => a + b, 0) - m.devHours.leave
  return { wait: w, back: { first: m.firstPass, rework: m.reworkH / wk, tests: (s.counters.unitFail + s.counters.uatFail + s.counters.verifyFail) / wk }, promise: { est: median(fin.map(c => (c.dueOriginal! - c.acceptedAt!) / DAY / (1 + (s.policy.margin ?? 0)))), said: median(fin.map(c => (c.dueOriginal! - c.acceptedAt!) / DAY)), took: median(fin.map(c => (c.verifiedAt! - c.acceptedAt!) / DAY)) }, flow: { in: m.arrivals / wk, out: m.verified / wk, open: m.unfinished }, leads: { admin: adm(L), devs: adm(V) }, urgent: { week: U.length / wk, top: U.length ? Math.max(...Object.values(by)) / U.length : 0, hours: dev ? m.devHours.support / dev : 0, fixing: m.devHours.support / wk, wait: median(U.filter(c => c.verifiedAt ?? c.demoReadyAt).map(c => { const a = Math.min(...c.tasks.map(i => s.tasks[i].startAt ?? Infinity)); return a === Infinity ? null : workMinutes(sim.cfg.cal, c.created, a) / 60 }).filter((x): x is number => x !== null)), work: median(U.map(c => c.effortH)), done: m.urgentH }, room: room(s.people.filter(p => p.role === 'dev' && p.led.leave < p.sched / 2)) }
}
/** Share of the day in use: the busiest team, and everyone else. */
function room(P: Sim['s']['people']) { const T: Record<string, [number, number]> = {}; for (const p of P) { const x = (T[p.home] ??= [0, 0]); x[0] += p.sched - p.led.leave - p.led.unused; x[1] += p.sched - p.led.leave } const L = Object.values(T).sort((a, b) => b[0] / b[1] - a[0] / a[1]), o = L.slice(1).reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]); return { busy: L[0][0] / L[0][1], rest: o[0] / o[1] } }
export const look = (c: { cfg: Partial<Config> }, seed: number) => facts(new Sim(worldOf(c), seed, [], true).runTo(START + HALF * DAY))
// ---------- results of every move under every cause, worked out in advance with the same engine
/** Middle value, middle change against no change, runs better, runs worse. */
export type Cell = [number | null, number | null, number, number]
export interface Outcomes { engine: string; n: number; seed: number; days: number; usual: Facts; causes: Record<string, { facts: Facts; v: Record<string, Partial<Record<Key, Cell>>>; year: (number | null)[][][] }> }
/** The full year, three ways: change nothing, the practice that fits, and the tempting one. Kept run by run, so the player's own year can be matched against it. */
export const YRUNS = 12, YSEED = 500, YEARS = ['none', 'plan', 'tempting'] as const
export const yearSpec = (c: Cause, own?: Year): RunSpec => ({ cfg: worldOf(c), seed: YSEED, days: YEAR, n: YRUNS, variants: own ? [{ name: 'you', decisions: yearDecisions(own) }] : [{ name: 'none', decisions: yearDecisions([]) }, { name: 'plan', decisions: yearDecisions([c.plan]) }, { name: 'tempting', decisions: yearDecisions([[c.tempting]]) }] })
export const thin = (r: Row) => SEEN.map(k => r3(r[k]))
export const thick = (x: (number | null)[]): Row => Object.fromEntries(SEEN.map((k, i) => [k, x[i]])) as Row
const r3 = (x: number | null) => x === null ? null : Math.round(x * 1000) / 1000
export function cells(rows: Row[][], names: string[]): Record<string, Partial<Record<Key, Cell>>> {
  return Object.fromEntries(names.map((n, v) => [n, Object.fromEntries(SEEN.map(k => { const d = rows.map(r => r[v][k] !== null && r[0][k] !== null ? r[v][k]! - r[0][k]! : null).filter((x): x is number => x !== null), g = LABEL[k].good || 1; return [k, [r3(median(rows.map(r => r[v][k]).filter((x): x is number => x !== null))), r3(median(d)), d.filter(x => x * g > 1e-6).length, d.filter(x => x * g < -1e-6).length]] }))]))
}
const mid = (F: any[]): any => typeof F[0] === 'object' && F[0] !== null ? Object.fromEntries(Object.keys(F[0]).map(k => [k, mid(F.map(f => f[k]))])) : r3(median(F.filter(x => x !== null)))
export const midFacts = (F: Facts[]): Facts => mid(F)
export type Effect = 'much' | 'some' | 'none' | 'worse'
/** A change counts only when three in four runs agree and it is large enough to notice. */
export function effect(k: Key, base: number | null, [, d, up, down]: Cell, n: number): Effect {
  if (d === null || !n) return 'none'; const g = LABEL[k].good || 1, size = k === 'attain' ? Math.abs(d) : Math.abs(d) / Math.max(1e-9, Math.abs(base ?? 0)), [a, b] = k === 'attain' ? [.04, .15] : [.05, .2]
  if (d * g > 0 && up >= .75 * n && size >= a) return size >= b ? 'much' : 'some'; if (d * g < 0 && down >= .75 * n && size >= a) return 'worse'; return 'none'
}
// ---------- the year
/** The same things happen in every version of the year, whatever the player decides. */
export const EVENTS: { q: number; title: string; text: string; actions: Action[] }[] = [
  { q: 1, title: 'The security reviewer is away for a week', text: 'No cover was arranged. Submissions wait until the reviewer is back.', actions: [{ type: 'gate', gate: 'isrp', days: 5, closed: true }] },
  { q: 2, title: 'The Vice President asks for one more thing', text: 'An urgent use case with a public date. It joins everything you already have.', actions: [{ type: 'inject', spec: { id: 'VPX', name: 'Executive outage map', portfolio: 'horizon', ctype: 'intermediate', effortH: 110, dueDays: 60, urgent: true, sponsor: 'Vice President', influence: 1 } }] },
  { q: 3, title: 'Three people take a long break', text: 'Everyone earned it. You have 27 people for three weeks.', actions: [{ type: 'leave', person: 'D3', days: 15 }, { type: 'leave', person: 'D9', days: 15 }, { type: 'leave', person: 'D15', days: 15 }] },
]
/** What is in force in each quarter. Up to three moves at a time. */
export type Year = string[][]
function quarterDecisions(q: number, was: string[], now: string[]): Timed[] { const t = START + q * QDAYS * DAY; return [...EVENTS.filter(e => e.q === q).flatMap(e => e.actions.map(a => ({ t, a }))), ...was.filter(x => !now.includes(x)).flatMap(x => move(x).off.map(a => ({ t, a }))), ...make(now.filter(x => !was.includes(x)), t)] }
export function yearDecisions(moves: Year): Timed[] { const at = (q: number) => moves[Math.min(q, moves.length - 1)] ?? []; return [0, 1, 2, 3].flatMap(q => quarterDecisions(q, q ? at(q - 1) : [], at(q))).sort((a, b) => a.t - b.t) }
export interface Num { attain: number | null; verified: number; fairLead: number | null; unfinished: number; urgentH: number | null; reworkH: number }
/** One quarter on its own. The pile is counted on the last day. Runs step by step, so a new quarter never repeats the old ones. */
export class YearRun {
  sim: Sim; out: Num[] = []; private p = { due: 0, met: 0, ver: 0, rew: 0 }; private was: string[] = []
  constructor(cfg: Config, seed: number) { this.sim = new Sim(cfg, seed, [], true) }
  step(now: string[]) {
    const q = this.out.length, S = this.sim, a = START + q * QDAYS * DAY, end = a + QDAYS * DAY; S.runTo(a)
    // Later agreements are queued as timed decisions, exactly as in a replay.
    for (const d of quarterDecisions(q, this.was, now)) if (d.t <= a) S.decide(d.a); else this.later.push(d)
    for (;;) { const i = this.later.findIndex(d => d.t < end); if (i < 0) break; const [d] = this.later.splice(i, 1); S.runTo(d.t); S.decide(d.a) } S.runTo(end); this.was = now
    const m = metrics(S), C = S.s.order.map(i => S.s.cases[i]), fin = (c: Case) => c.verifiedAt ?? c.demoReadyAt, U = C.filter(c => c.urgent && c.created >= a && fin(c) !== undefined), D = C.filter(c => isDelivery(c) && c.status !== 'cancelled' && c.created < end && (c.verifiedAt ?? end) > a), p = this.p
    this.out.push({ attain: m.due - p.due ? (m.metRevised - p.met) / (m.due - p.due) : null, verified: m.verified - p.ver, fairLead: D.length ? D.reduce((x, c) => x + (Math.min(c.verifiedAt ?? end, end) - Math.max(c.created, a)) / DAY, 0) / D.length : null, unfinished: m.unfinished, urgentH: median(U.map(c => workMinutes(S.cfg.cal, c.created, fin(c)!) / 60)), reworkH: m.reworkH - p.rew })
    this.p = { due: m.due, met: m.metRevised, ver: m.verified, rew: m.reworkH }; return this
  }
  private later: Timed[] = []
}
export const quarters = (cfg: Config, seed: number, moves: Year, upto: number) => { const r = new YearRun(cfg, seed); for (let q = 0; q < upto; q++) r.step(moves[Math.min(q, moves.length - 1)] ?? []); return r.out }
/** One quarter against the old trend. A gap too small to notice counts as level. */
export function against(k: Key, a: number | null, b: number | null): 'up' | 'same' | 'dn' | null { if (a === null || b === null) return null; const d = (a - b) * (LABEL[k].good || 1), near = k === 'attain' ? .04 : Math.abs(b) * .05; return Math.abs(d) <= near ? 'same' : d > 0 ? 'up' : 'dn' }
/** The value in words. Things that are counted are whole numbers. */
export const show = (k: Key, x: number | null) => val(k, x !== null && (k === 'unfinished' || k === 'verified' || k === 'fairLead' || k === 'reworkH') ? Math.round(x) : x)
/** What may get worse when something else gets better. */
export const SIDES: { id: Key | 'none'; n: string }[] = [{ id: 'verified', n: 'We deliver less' }, { id: 'unfinished', n: 'The pile grows' }, { id: 'urgentH', n: 'Urgent work waits longer' }, { id: 'reworkH', n: 'More work is done twice' }, { id: 'none', n: 'Nothing gets clearly worse' }]
export const GUESS: [Effect, string][] = [['much', 'Much better'], ['some', 'A little better'], ['none', 'No clear change'], ['worse', 'Worse']]
export const worse = (C: Partial<Record<Key, Cell>>, base: Partial<Record<Key, Cell>>, n: number) => SIDES.filter(s => s.id !== 'none' && effect(s.id, base[s.id]?.[0] ?? null, C[s.id]!, n) === 'worse').map(s => s.id as Key)
export interface Play { pid: string; cid: string; n: number; step: 'why' | 'plan' | 'call' | 'year' | 'end'; asked: Q[]; named: string | null; draft: string[]; say: string | null; guess: Effect | null; side: Key | 'none' | null; stop: number | null; year: Year; done: number; logged?: boolean }
export const fresh = (pid: string, cid: string, n = 0): Play => ({ pid, cid, n, step: 'why', asked: [], named: null, draft: [], say: null, guess: null, side: null, stop: null, year: [], done: 0 })
export const causeOf = (p: Play): Cause => PROBLEMS.find(x => x.id === p.pid)!.causes.find(c => c.id === p.cid)!
/** Which reason is behind it changes each time, and all three come up before one repeats. */
export const pickCause = (P: Problem, seen: string[]) => { const left = P.causes.filter(c => !seen.includes(c.id)), L = left.length ? left : P.causes; return L[(P.id.length + seen.length) % L.length].id }
/** The five habits, judged only on what the player did in this year. */
export function habits(p: Play, tripped: boolean, helps: (id: string) => boolean, year?: { cells: Record<string, Partial<Record<Key, Cell>>>; n: number }): { id: string; q: string; ok: boolean | null; why: string }[] {
  const c = causeOf(p), first = p.year[0] ?? [], K = first.map(move), adds = K.filter(m => m.kind === 'add').length, hard = K.filter(m => m.hard), told = p.asked.includes(c.tell), blind = hard.filter(m => !told || !helps(m.id)), w = year && worse(year.cells.you, year.cells.none, year.n), at = p.stop ?? 0, changed = p.year.slice(at).some((y, i) => JSON.stringify(y) !== JSON.stringify(p.year[at + i - 1]))
  return [
    { id: 'limit', q: 'Find the limit', ok: p.named === p.cid, why: p.named === p.cid ? `You named it: ${c.name.toLowerCase()}.` : `You said “${causeName(p.named)}”. It was “${c.name}”.` },
    { id: 'less', q: 'Remove before you add', ok: K.length ? adds < K.length : null, why: !K.length ? 'You made no move in the first quarter.' : adds < K.length ? 'You stopped or changed something, not only added.' : 'Everything in your plan was extra work for the same people.' },
    { id: 'undo', q: 'Can we undo it?', ok: hard.length ? !blind.length : K.length ? true : null, why: !K.length ? 'You made no move in the first quarter.' : !hard.length ? 'Your moves could all be undone, so deciding fast was right.' : !blind.length ? `“${hard[0].name}” is hard to undo, and the facts pointed to it first.` : told ? `“${blind[0].name}” is hard to undo, and nothing you saw pointed to it.` : `“${blind[0].name}” is hard to undo, and you had not asked the question that mattered.` },
    { id: 'next', q: 'Look one step further', ok: w ? (p.side === 'none' ? !w.length : w.includes(p.side as Key)) : null, why: !w ? 'Checking.' : `You said “${SIDES.find(s => s.id === p.side)?.n.toLowerCase() ?? 'nothing'}”. ` + (w.length ? `What got worse: ${w.map(k => SIDES.find(s => s.id === k)!.n.toLowerCase()).join(', ')}.` : 'Nothing got clearly worse.') },
    { id: 'stop', q: 'Set a stop signal', ok: !p.stop ? false : tripped ? changed : true, why: !p.stop ? 'You set no point at which you would think again.' : !tripped ? 'You set one, and it did not go off.' : changed ? 'It went off, and you changed course.' : 'It went off, and you kept going.' },
  ]
}
const causeName = (id: string | null) => PROBLEMS.flatMap(p => p.causes).find(c => c.id === id)?.name ?? 'not sure'
// ---------- reading the evidence
/** One answer: a plain sentence, whether it is unusual, and the numbers next to those of a well-run section. */
export interface Reading { head: string; odd: boolean; same: boolean; note: string; rows: { n: string; v: number; u: number; t: string; ut: string }[] }
const num = (x: number) => (x >= 9.95 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('en'), pc = (x: number) => Math.round(x * 100) + '%', days = (x: number) => Math.round(x) === 1 ? '1 day' : `${Math.round(x)} days`
export const STEPS: [keyof Facts['wait'], string, string][] = [['start', 'Before anyone starts it', 'before anyone starts it'], ['review', 'Security review', 'for security review'], ['approvals', 'Other approvals', 'for other approvals'], ['release', 'Release slot', 'for a release slot'], ['leads', 'A lead’s attention', 'for a lead'], ['people', 'A free person', 'for a free person']]
export function read(q: Q, f: Facts, u: Facts): Reading {
  const R = (n: string, v: number | null, w: number | null, t: (x: number) => string) => ({ n, v: v ?? 0, u: w ?? 0, t: v === null ? 'none' : t(v), ut: w === null ? 'none' : t(w) })
  if (q === 'wait') { const L = STEPS.map(([k, n, w]) => ({ n, w, v: f.wait[k] / f.wait.items, u: u.wait[k] / u.wait.items })), x = L.filter(r => r.v - r.u >= 4 && r.v >= 1.8 * r.u).sort((a, b) => b.v / b.u - a.v / a.u)[0]; return { head: x ? `Each request waits ${days(x.v)} ${x.w}. ${days(x.u).replace(/^./, c => c.toUpperCase())} is usual.` : 'No step holds work much longer than usual.', odd: !!x, same: true, note: 'Average days each accepted request waits.', rows: L.map(r => R(r.n, r.v, r.u, days)) } }
  if (q === 'back') { const back = 1 - (f.back.first ?? 1), ub = 1 - (u.back.first ?? 1), a = back > 1.6 * ub, b = f.back.tests > 3 * u.back.tests; return { head: a ? `Security sends back ${pc(back)} of first submissions. ${pc(ub)} is usual.` : b ? `${num(f.back.tests)} tests fail each week. ${num(u.back.tests)} is usual.` : 'Work comes back about as often as usual.', odd: a || b, same: false, note: 'Each line has its own scale.', rows: [R('Sent back by security', back, ub, pc), R('Failed tests a week', f.back.tests, u.back.tests, num), R('Hours of repeat work a week', f.back.rework, u.back.rework, num)] } }
  if (q === 'promise') { const e = f.promise.est ?? 0, s = f.promise.said ?? 0, t = f.promise.took ?? 0, a = s < .8 * e, b = t > 1.15 * s; return { head: a ? `Leads estimate ${days(e)}. We promise ${days(s)}.` : b ? `We promise what leads estimate, ${days(s)}. The work takes ${days(t)}.` : `We promise what leads estimate, ${days(s)}, and finished work took about that or less.`, odd: a || b, same: true, note: 'Middle value, from yes to the date. Finished work only.', rows: [R('What the lead estimates', e, u.promise.est, days), R('What we promise', s, u.promise.said, days), R('What it takes', t, u.promise.took, days)] } }
  if (q === 'flow') { const a = f.flow.in >= 1.6 * u.flow.in, b = f.flow.out <= .7 * u.flow.out; return { head: a ? `${num(f.flow.in)} requests arrive each week. ${num(u.flow.in)} is usual.` : b ? `A normal amount arrives, but only ${num(f.flow.out)} leave each week. ${num(u.flow.out)} is usual.` : 'About the usual amount arrives and leaves.', odd: a || b, same: true, note: 'Requests a week. Support calls not counted.', rows: [R('Arrive', f.flow.in, u.flow.in, num), R('Finished', f.flow.out, u.flow.out, num)] } }
  if (q === 'leads') { const a = f.leads.devs >= .3, b = f.leads.admin >= .75; return { head: a ? `Everyone loses ${pc(f.leads.devs)} of the day to reports and admin. ${pc(u.leads.devs)} is usual.` : b ? `Leads lose ${pc(f.leads.admin)} of the day to reports and admin. ${pc(u.leads.admin)} is usual.` : 'Reports and admin take about the usual time.', odd: a || b, same: true, note: 'Share of the working day, meetings included.', rows: [R('Leads', f.leads.admin, u.leads.admin, pc), R('Everyone else', f.leads.devs, u.leads.devs, pc)] } }
  if (q === 'urgent') { const a = f.urgent.week >= 3 * u.urgent.week; return { head: a ? `${num(f.urgent.week)} urgent requests a week take ${pc(f.urgent.hours)} of our working time.` : `Only ${num(f.urgent.week)} urgent requests a week. Each has ${num(f.urgent.work ?? 0)} hours of work in it, but takes ${num(f.urgent.done ?? 0)} to finish.`, odd: a, same: false, note: 'Each line has its own scale.', rows: [R('Urgent requests a week', f.urgent.week, u.urgent.week, num), R('Share of our working time', f.urgent.hours, u.urgent.hours, pc), R('Hours of work in each', f.urgent.work, u.urgent.work, num), R('Hours until finished', f.urgent.done, u.urgent.done, num)] } }
  const a = f.room.busy >= .95 && f.room.rest < .75, b = f.room.rest >= .85; return { head: a ? `One team is full. The others use ${pc(f.room.rest)} of their time.` : b ? `Every team is nearly full. Even the quiet ones use ${pc(f.room.rest)} of their time.` : 'No team is full.', odd: a || b, same: true, note: 'Share of working time in use. People on long leave not counted.', rows: [R('Busiest team', f.room.busy, u.room.busy, pc), R('The other teams', f.room.rest, u.room.rest, pc)] }
}
/** Short names for the measures the player steers by. */
export const NAME: Partial<Record<Key, string>> = { attain: 'Dates met', fairLead: 'Average time open', unfinished: 'Unfinished work', verified: 'Delivered', urgentH: 'Time to finish urgent work', reworkH: 'Repeat work' }
export const WATCH: Key[] = ['attain', 'verified', 'unfinished', 'fairLead', 'urgentH', 'reworkH']
/** The stop signal: at the chosen quarter, the main measure is no better than the old trend. */
export const tripped = (p: Play, you: Num[], none: Num[]) => { const k = PROBLEMS.find(x => x.id === p.pid)!.key as keyof Num; return !!p.stop && p.done >= p.stop && against(k as Key, you[p.stop - 1]?.[k] ?? null, none[p.stop - 1]?.[k] ?? null) !== 'up' }
const lower = (s: string) => /^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1), list = (L: string[]) => L.length < 2 ? L[0] ?? '' : `${L.slice(0, -1).join(', ')} and ${L.at(-1)}`
/** The whole strategy in two sentences, written from the player's own choices. */
export function sentence(p: Play): string { const n = causeName(p.named); return `${p.named ? `The limit: ${lower(n)}.` : 'We do not know the limit yet.'} ${p.draft.length ? `This year we ${list(p.draft.map(i => lower(move(i).name)))}. We add nothing else until we see the result.` : 'This year we change nothing and watch.'}` }
/** Which moves help for which reason. One line that sums up the grid. */
export function pattern(P: Problem, O: Outcomes, k: Key): string {
  const fx = (c: Cause, m: string) => O.causes[c.id].v[m]?.[k] ? effect(k, O.causes[c.id].v.none[k]![0], O.causes[c.id].v[m][k]!, O.n) : 'none', good = (e: Effect) => e === 'much' || e === 'some', A = MOVES.filter(m => P.causes.some(c => movesFor(c).includes(m))).map(m => ({ m, n: P.causes.filter(c => good(fx(c, m.id))).length })), all = A.filter(x => x.n === 3), one = A.filter(x => x.n === 1)
  return `${all.length ? `${list(all.map(x => `“${x.m.name}”`))} ${all.length > 1 ? 'help' : 'helps'} whatever the reason.` : 'No single move helps for all three reasons.'}${one.length ? ` ${one.length} ${one.length > 1 ? 'moves help' : 'move helps'} for one reason only.` : ''}`
}
