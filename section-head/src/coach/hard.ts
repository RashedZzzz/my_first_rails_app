import { addWorkdays, DAY, START, WEEK } from '../engine/calendar'
import { baseConfig } from '../engine/config'
import { Sim } from '../engine/engine'
import { isDelivery, median, metrics } from '../engine/metrics'
import type { Config, Timed } from '../engine/types'
import { CALLS, type HardCall, type Situation } from '../content/hard'
/** One decision, played in twenty versions of each situation. Situations differ in one thing only. */
export const HRUNS = 20, HSEED = 900
export const callOf = (id: string) => CALLS.find(c => c.id === id)!
export const setting = (s: Situation): Config => ({ ...baseConfig(), ...structuredClone(s.cfg), policy: { ...baseConfig().policy, ...s.policy } })
export interface One { kept: boolean; whole: boolean; days: number | null; big: number; use: number; live: number; fixed: boolean; approvals: number; spare: number }
/** Plays one answer in one version of one situation. The answer is given after the first week. */
export function once(c: HardCall, s: Situation, answer: string, seed: number): One {
  const a = c.answers.find(x => x.id === answer)!, t0 = START + 7 * DAY, dec: Timed[] = [...(c.trigger?.(s, a) ?? []), ...a.on(s)].map(x => 't' in x ? x : { t: t0, a: x }), S = new Sim(setting(s), seed, dec, true).runTo(START + c.days * DAY), m = metrics(S), f = S.s.focal ? S.s.cases[S.s.focal] : undefined, done = f?.verifiedAt, L = S.s.order.map(i => S.s.cases[i]).filter(x => isDelivery(x) && x.type !== 'small' && !x.id.startsWith('FOC')), wish = c.wish ? addWorkdays(S.cfg.cal, t0, c.wish + 1) : 0, per = new Map<string, number>(), live = (s.list ?? []).filter(r => S.s.cases[r.id]?.verifiedAt)
  for (const t of Object.values(S.s.tasks)) if (t.kind === 'gate' && isDelivery(S.s.cases[t.caseId])) for (const r of t.recs) if (r.decidedAt && r.submittedAt >= START) per.set(t.caseId, (per.get(t.caseId) ?? 0) + (r.decidedAt - r.submittedAt) / DAY)
  return { kept: !!(f && done && f.due && done <= f.due), whole: !!(done && done <= wish && !a.part), days: done ? (done - t0) / DAY : null, big: L.filter(x => x.verifiedAt && x.verifiedAt >= START).length, use: live.reduce((x, r) => x + r.value * (S.s.t - S.s.cases[r.id].verifiedAt!) / WEEK, 0), live: live.length, fixed: (s.list ?? []).filter(r => r.due).every(r => { const k = S.s.cases[r.id]; return !!k?.verifiedAt && k.verifiedAt <= k.dueOriginal! }), approvals: median([...per.values()]) ?? 0, spare: m.devHours.unused / Math.max(1, Object.values(m.devHours).reduce((x, y) => x + y, 0) - m.devHours.leave) }
}
/** Twenty versions in one line: how often it worked, the middle result, and in how many versions it beat the answer that changes nothing. */
export interface HardCell { kept: number; whole: number; days: number | null; big: number; use: number; live: number; fixed: number; up: number }
export type Cells = Record<string, HardCell>
export interface HardData { n: number; seed: number; cells: Record<string, Record<string, Cells>>; look: Record<string, Record<string, { approvals: number; spare: number }>> }
const mid = (L: (number | null)[]) => median(L.filter((x): x is number => x !== null)) ?? 0, r1 = (x: number) => Math.round(x * 10) / 10
export const summary = (R: One[], still: One[], k: 'kept' | 'big' | 'use'): HardCell => ({ kept: R.filter(x => x.kept).length, whole: R.filter(x => x.whole).length, days: R.filter(x => x.days !== null).length * 2 >= R.length ? Math.round(mid(R.map(x => x.days))) : null, big: r1(mid(R.map(x => x.big))), use: Math.round(mid(R.map(x => x.use))), live: r1(mid(R.map(x => x.live))), fixed: R.filter(x => x.fixed).length, up: R.filter((x, i) => +x[k] > +still[i][k]).length })
export const looks = (R: One[]) => ({ approvals: r1(mid(R.map(x => x.approvals))), spare: Math.round(mid(R.map(x => x.spare)) * 100) / 100 })
/** Best: the top result, or as good as the top, and quick. Less: it clearly helps, but later or by less. None: no better than changing nothing, or it breaks the promise. */
export type Verdict = 'best' | 'less' | 'none'
export function verdicts(c: HardCall, cells: Cells, n: number): Record<string, Verdict> {
  const ids = c.answers.map(a => a.id), out: Record<string, Verdict> = {}
  if (c.measure === 'kept') { const ok = ids.filter(i => cells[i].kept * 10 >= n * 6), fast = Math.min(...ok.map(i => cells[i].days!)); for (const i of ids) out[i] = !ok.includes(i) ? 'none' : cells[i].days! <= fast * 1.25 ? 'best' : 'less'; return out }
  const k = c.measure, clear = ids.filter(i => i !== c.still && cells[i].fixed * 4 >= n * 3 && cells[i].up * 4 >= n * 3 && cells[i][k] >= cells[c.still][k] * 1.05), top = Math.max(...clear.map(i => cells[i][k]))
  for (const i of ids) out[i] = !clear.length ? (i === c.still ? 'best' : 'none') : !clear.includes(i) ? 'none' : cells[i][k] >= top * .95 ? 'best' : 'less'
  return out
}
