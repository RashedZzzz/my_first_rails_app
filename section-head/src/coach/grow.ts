import { DAY, START, WEEK } from '../engine/calendar'
import { baseConfig } from '../engine/config'
import { Sim } from '../engine/engine'
import { isDelivery, median, metrics } from '../engine/metrics'
import type { Action, Config, Timed } from '../engine/types'
import { HABITS, habit, SELF, STAGES, type HabitId } from '../content/grow'
/** Three years of a new section, half a year at a time. Habits take time to learn, and leads can only teach so much at once. */
export const HALVES = 6, HWEEKS = 26, HDAYS = HWEEKS * 7
/** What the game assumes about learning. One habit alone takes four weeks. Several at once share the same teaching time. */
export const LEARN = { weeks: 4, all: 60, leads: 240 }
export type Path = HabitId[][]
/** A new section: everyone is new, work comes back often, and dates are set to please. */
export function newSection(have: HabitId[] = []): Config {
  const c = baseConfig(), setup: Action[] = [...Array.from({ length: 25 }, (_, i): Action => ({ type: 'onboard', person: 'd' + (i + 1), days: 90, f: .7 })), ...have.flatMap(h => habit(h).on)]
  return { ...c, demand: [1, 5], support: [14, 22], slots: 2, adminMin: 80, leadMin: 240, isrpReturn: .45, repeatShare: .75, otherReturn: .25, pUnit: .35, pUat: .45, pVerify: .25, notice: 15, switchMin: 25, setup, policy: { ...c.policy, margin: -.3 } }
}
/** The week in which each habit works, counted from the start. Teaching time is shared equally by everything being learned. */
export function learned(path: Path, have: HabitId[] = []): Partial<Record<HabitId, number>> {
  const out: Partial<Record<HabitId, number>> = {}, busy = new Map<HabitId, number>(); have.forEach(h => { out[h] = 0 })
  for (let w = 0; w < HALVES * HWEEKS; w++) {
    if (w % HWEEKS === 0) for (const h of path[w / HWEEKS] ?? []) if (out[h] === undefined && !busy.has(h)) busy.set(h, 0)
    const k = busy.size; if (!k) continue; for (const [h, x] of busy) { const y = x + 1 / LEARN.weeks / k; if (y > 1 - 1e-9) { out[h] = w + 1; busy.delete(h) } else busy.set(h, y) }
  } return out
}
/** Weeks in which something is being learned. */
export function teaching(path: Path, have: HabitId[] = []): number[] { const L = learned(path, have), W = new Set<number>(); path.forEach((hs, q) => hs.forEach(h => { if (have.includes(h)) return; for (let w = q * HWEEKS; w < Math.min(HALVES * HWEEKS, L[h] ?? Infinity); w++) W.add(w) })); return [...W].sort((a, b) => a - b) }
export function growDecisions(path: Path, have: HabitId[] = []): Timed[] {
  const L = learned(path, have), D: Timed[] = teaching(path, have).flatMap(w => [{ t: START + w * WEEK, a: { type: 'load', minutes: LEARN.all, who: 'all' } as Action }, { t: START + w * WEEK, a: { type: 'load', minutes: LEARN.leads, who: 'leads' } as Action }])
  for (const h of HABITS) if (L[h.id] !== undefined && !have.includes(h.id)) h.on.forEach(a => D.push({ t: START + L[h.id]! * WEEK, a })); return D.map((d, i) => ({ d, i })).sort((a, b) => a.d.t - b.d.t || a.i - b.i).map(x => x.d)
}
export interface Half { found: number | null; attain: number | null; out: number; in: number; open: number; days: number | null; twice: number; urgent: number | null }
/** Half a year at a time. Every number belongs to that half-year only. The pile is counted on its last day. */
export class GrowRun {
  sim: Sim; out: Half[] = []; path: Path = []; private p = { due: 0, met: 0, ver: 0, arr: 0, dec: 0, rew: 0, work: 0 }
  constructor(private seed: number, private have: HabitId[] = []) { this.sim = new Sim(newSection(have), seed, [], true) }
  step(now: HabitId[]) {
    const q = this.out.length, S = this.sim, a = START + q * HDAYS * DAY, end = a + HDAYS * DAY; this.path = [...this.path, now]
    for (const d of growDecisions(this.path, this.have)) if (d.t >= a && d.t < end) { S.runTo(d.t); S.decide(d.a) } S.runTo(end)
    const m = metrics(S), C = S.s.order.map(i => S.s.cases[i]), D = C.filter(c => isDelivery(c) && c.type !== 'small' && c.verifiedAt !== undefined && c.verifiedAt > a && c.verifiedAt <= end), B = S.s.blockers.filter(b => b.discoveredAt !== undefined && b.discoveredAt > a), U = C.filter(c => c.urgent && c.created >= a && (c.verifiedAt ?? c.demoReadyAt)), p = this.p, work = m.reworkH + m.hours.direct
    this.out.push({ found: median(B.map(b => (b.discoveredAt! - b.occurred) / DAY)), attain: m.due - p.due ? (m.metRevised - p.met) / (m.due - p.due) : null, out: m.verified - p.ver, in: m.arrivals - p.arr, open: m.unfinished, days: median(D.map(c => (c.verifiedAt! - c.created) / DAY)), twice: (m.reworkH - p.rew) / Math.max(1, work - p.work), urgent: median(U.map(c => ((c.verifiedAt ?? c.demoReadyAt)! - c.created) / DAY)) })
    this.p = { due: m.due, met: m.metRevised, ver: m.verified, arr: m.arrivals, dec: 0, rew: m.reworkH, work }; return this
  }
}
export const growth = (path: Path, seed: number, have: HabitId[] = [], halves = HALVES): Half[] => { const r = new GrowRun(seed, have); for (let q = 0; q < halves; q++) r.step(path[q] ?? []); return r.out }
const HALF: Record<keyof Half, number> = { found: 1, attain: 2, out: 0, in: 0, open: 0, days: 0, twice: 2, urgent: 1 }
/** The middle of many versions, half-year by half-year. */
export const midHalf = (R: Half[][]): Half[] => R[0].map((_, q) => Object.fromEntries((Object.keys(HALF) as (keyof Half)[]).map(k => { const x = median(R.map(r => r[q][k]).filter((x): x is number => x !== null)); return [k, x === null ? null : +x.toFixed(HALF[k])] })) as unknown as Half)
/** The four tests. A stage counts only when all the earlier ones are met in the same half-year. */
export const TESTS: ((h: Half) => boolean)[] = [h => h.found !== null && h.found <= 3, h => h.out >= h.in * .95, h => h.attain !== null && h.attain >= .6, h => h.days !== null && h.days <= 150]
export const stageOf = (h: Half) => { let n = 1; for (const t of TESTS) { if (!t(h)) break; n++ } return n }
export interface Ready { id: string; name: string; say: string; learn: string; path: Path }
const of = (n: number) => HABITS.filter(x => x.stage === n).map(x => x.id)
export const PATHS: Ready[] = [
  { id: 'none', name: 'Change nothing', say: 'Work hard and hope it settles.', learn: 'Effort does not make a section grow up. The pile triples, and no date is kept.', path: [] },
  { id: 'ai', name: 'AI tools first', say: 'Start with the newest tool. Fix the basics later.', learn: 'Coding gets faster, but coding was not what everyone waited for. You lose a year.', path: [['ai'], of(2), of(3), of(4), ['root', 'teach']] },
  { id: 'slow', name: 'One habit each half-year', say: 'Never rush. One change at a time.', learn: 'Each step works, but three years pass before there are enough of them.', path: [['owner'], ['lean'], ['decline'], ['margin'], ['quality'], ['bundle']] },
  { id: 'all', name: 'Everything at once', say: 'Launch all eleven habits in week one.', learn: 'For ten months everyone is learning and nothing works yet. In real life, many sponsors stop such a plan before it pays off.', path: [HABITS.map(x => x.id)] },
  { id: 'step', name: 'One stage at a time', say: 'Two or three habits each half-year, in order.', learn: 'Calm and safe. Each stage holds before the next one starts.', path: [of(2), of(3), of(4), of(5)] },
  { id: 'fast', name: 'Four basics, then keep going', say: 'See the work, stop reports, say no and promise honestly. Then the rest.', learn: 'Fewest open projects from the first half-year to the last. One stage at a time ends about as mature, with less strain at the start.', path: [['owner', 'lean', 'decline', 'margin'], ['precheck', 'bundle', 'quality', 'share'], of(5)] },
]
export const GRUNS = 16, GSEED = 41
/** `one` is the first version alone, so a test can play it again and compare. `high` counts the versions that end at stage 4 or 5. */
export interface GrowData { n: number; seed: number; paths: Record<string, Half[]>; one: Record<string, Half[]>; high: Record<string, number> }
/** Reads six answers. The first weak area in the order of the stages decides where a section stands. */
export function profile(a: number[]) {
  const ok = SELF.map((s, i) => a[i] >= 2), hold = [2, 3, 4, 5].find(n => SELF.some((s, i) => s.stage === n && !ok[i])), stage = hold ? hold - 1 : 5, open = SELF.map((s, i) => ({ s, i, v: a[i] })).filter(x => x.v < 3), first = open.filter(x => x.v < 2)[0] ?? open[0]
  return { stage, name: STAGES[stage - 1].name, next: first?.s, have: [...new Set(SELF.flatMap((s, i) => s.gives[a[i]] ?? []))] as HabitId[], good: a.filter(x => x === 3).length }
}
