import { START, DAY } from './calendar'
import { Sim } from './engine'
import { median, metrics, pct, type Metrics } from './metrics'
import type { Action, Config, Timed } from './types'
export interface Variant { name: string; decisions: Timed[]; cfg?: Partial<Config> }
export interface RunSpec { cfg: Config; seed: number; days: number; n: number; variants: Variant[] }
export const KEYS = ['verified', 'verifiedBig', 'attain', 'fairLead', 'leadDays', 'urgentH', 'discDays', 'firstPass', 'reworkH', 'isrpFixH', 'meetingH', 'overheadH', 'plannedH', 'switches', 'extraH', 'unfinished', 'oldestDays', 'overdue', 'topShare', 'util', 'cash', 'imputed', 'focalDays', 'focalMet', 'undiscovered'] as const
export type Key = (typeof KEYS)[number]
export type Row = Record<Key, number | null>
export const LABEL: Record<Key, { n: string; unit: string; good: 1 | -1 | 0; d: string }> = {
  verified: { n: 'Verified deliveries', unit: '', good: 1, d: 'Unique requests verified in production in the period. Patches and demos excluded.' }, verifiedBig: { n: 'Verified use cases', unit: '', good: 1, d: 'Intermediate and substantial only.' }, attain: { n: 'Dates met', unit: '%', good: 1, d: 'Share of all commitments due in the period, including unfinished ones.' },
  fairLead: { n: 'Average time open', unit: ' days', good: -1, d: 'Average calendar days open in the run for every request, finished or not. Slow unfinished work cannot hide.' }, leadDays: { n: 'Request to verified (median)', unit: ' days', good: -1, d: 'Finished work only. Read together with unfinished work.' }, urgentH: { n: 'Urgent response (median)', unit: ' h', good: -1, d: 'Working hours from arrival to completion for finished urgent items.' },
  discDays: { n: 'Time to discover a blocker', unit: ' days', good: -1, d: 'Median working days from return to discovery.' }, firstPass: { n: 'ISRP first-pass clearance', unit: '%', good: 1, d: 'First submissions decided in the period that were approved.' }, reworkH: { n: 'Rework', unit: ' h', good: -1, d: 'Team hours correcting findings.' }, isrpFixH: { n: 'ISRP comment rework', unit: ' h', good: -1, d: 'Team hours answering ISRP comments.' },
  meetingH: { n: 'Meeting time', unit: ' h', good: -1, d: 'Staff-hours in scheduled meetings.' }, overheadH: { n: 'All coordination and learning time', unit: ' h', good: 0, d: 'Meetings, preparation, training and administration.' }, plannedH: { n: 'Planned project work done', unit: ' h', good: 1, d: 'Hours on intermediate and substantial cases.' }, switches: { n: 'Mid-work switches', unit: '', good: -1, d: 'Actual switches away from unfinished work.' }, extraH: { n: 'Extra hours', unit: ' h', good: -1, d: 'Unpaid evening or weekend work, tracked separately.' },
  unfinished: { n: 'Unfinished at the end', unit: '', good: -1, d: 'Requests open at the horizon.' }, oldestDays: { n: 'Oldest unfinished', unit: ' days', good: -1, d: 'Calendar age of the oldest open request.' }, overdue: { n: 'Overdue now', unit: '', good: -1, d: 'Open past the committed date.' }, topShare: { n: 'Work held by five people', unit: '%', good: -1, d: 'Share of developer work done by the five busiest.' }, util: { n: 'Time in use', unit: '%', good: 0, d: 'High is not automatically good.' },
  cash: { n: 'Extra cash cost', unit: ' AED', good: -1, d: 'Licences and tools at fictional rates.' }, imputed: { n: 'Value of staff time used', unit: ' AED', good: 0, d: 'Hours × fictional rate. Payroll itself does not change.' }, focalDays: { n: 'Focal work ready after', unit: ' days', good: -1, d: 'Calendar days from the start.' }, focalMet: { n: 'Focal date met', unit: '%', good: 1, d: 'Share of runs meeting the current committed date.' }, undiscovered: { n: 'Blockers still unseen', unit: '', good: -1, d: 'Returned work nobody has picked up at the horizon.' },
}
export const pick = (m: Metrics): Row => Object.fromEntries(KEYS.map(k => [k, m[k] as number | null])) as Row
export function runOne(cfg: Config, seed: number, days: number, v: Variant): Row { return pick(metrics(new Sim({ ...cfg, ...v.cfg }, seed, v.decisions, true).runTo(START + days * DAY))) }
/** Same seed means the same external event tape for every variant. */
export function runPair(spec: RunSpec, i: number): Row[] { return spec.variants.map(v => runOne(spec.cfg, spec.seed + i, spec.days, v)) }
export interface Stat { n: number; med: number | null; p10: number | null; p90: number | null; mean: number | null }
export interface Diff { n: number; med: number | null; mean: number | null; p10: number | null; p90: number | null; better: number; tie: number; worse: number }
export interface Summary { n: number; stats: Record<Key, Stat>[]; diffs: Record<Key, Diff>[] }
export function summarise(rows: Row[][]): Summary {
  const V = rows[0]?.length ?? 0, stats: any[] = [], diffs: any[] = [], avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null
  for (let v = 0; v < V; v++) {
    const st: any = {}, df: any = {}
    for (const k of KEYS) {
      const a = rows.map(r => r[v][k]).filter((x): x is number => x !== null); st[k] = { n: a.length, med: median(a), p10: pct(a, .1), p90: pct(a, .9), mean: avg(a) }
      const d = rows.map(r => r[v][k] !== null && r[0][k] !== null ? r[v][k]! - r[0][k]! : null).filter((x): x is number => x !== null), g = LABEL[k].good || 1, e = 1e-6; df[k] = { n: d.length, med: median(d), mean: avg(d), p10: pct(d, .1), p90: pct(d, .9), better: d.filter(x => x * g > e).length, tie: d.filter(x => Math.abs(x) <= e).length, worse: d.filter(x => x * g < -e).length }
    } stats.push(st); diffs.push(df)
  } return { n: rows.length, stats, diffs }
}
/** Share of runs that reach a stated target, per option. Runs without a value are reported, never guessed. */
export function chance(rows: Row[][], k: Key, target: number) { return rows[0].map((_, v) => { const a = rows.map(r => r[v][k]).filter((x): x is number => x !== null), hit = a.filter(x => LABEL[k].good < 0 ? x <= target + 1e-9 : x >= target - 1e-9).length; return { hit, n: a.length, missing: rows.length - a.length } }) }
export const val = (k: Key, x: number | null) => x === null ? 'not available' : LABEL[k].unit === '%' ? Math.round(x * 100) + '%' : (Math.abs(x) >= 100 ? Math.round(x).toLocaleString('en') : (Math.round(x * 10) / 10).toString()) + LABEL[k].unit
const low = (x: string) => /^[A-Z]{2}/.test(x) ? x : x[0].toLowerCase() + x.slice(1)
/** Plain-English verdict that refuses to name a winner on weak evidence. */
export function verdict(S: Summary, names: string[], v: number, keys: Key[] = ['verified', 'attain', 'fairLead']): { text: string; strength: 'none' | 'weak' | 'clear' | 'mixed' } {
  const rs = keys.map(k => ({ k, d: S.diffs[v][k] })), good = rs.filter(r => r.d.n && r.d.better > .6 * r.d.n), bad = rs.filter(r => r.d.n && r.d.worse > .6 * r.d.n)
  if (rs.every(r => r.d.better + r.d.worse === 0)) return { text: `${names[v]} made no measurable difference in these runs.`, strength: 'none' }
  const say = (r: (typeof rs)[0], w: 'better' | 'worse') => `${low(LABEL[r.k].n)} was ${w} in ${r.d[w]} of ${r.d.n}`
  if (good.length && bad.length) return { text: `Mixed result for ${names[v]}: ${say(good[0], 'better')} runs, but ${say(bad[0], 'worse')}. This is a trade-off, not a win.`, strength: 'mixed' }
  // A change that is common but tiny is not a result worth acting on.
  const tiny = (r: (typeof rs)[0]) => { const b = Math.abs(S.stats[0][r.k].med ?? 0); return b > 0 && Math.abs(r.d.med ?? 0) < .02 * b }
  if (good.length && good.every(tiny)) return { text: `${names[v]} made little real difference. ${say(good[0], 'better').replace(/^./, c => c.toUpperCase())} runs, but the typical change was only ${val(good[0].k, Math.abs(good[0].d.med ?? 0))} on ${val(good[0].k, S.stats[0][good[0].k].med)}.`, strength: 'weak' }
  const small = good.filter(tiny), real = good.filter(r => !tiny(r))
  if (good.length) return { text: `In these fictional runs, with ${names[v]} ${real.map(r => say(r, 'better')).join('; ')}.${small.length ? ` But ${small.map(r => low(LABEL[r.k].n)).join(' and ')} barely changed.` : ''}${S.n < 30 ? ' Too few runs to rely on.' : ''}`, strength: S.n < 30 ? 'weak' : 'clear' }
  if (bad.length) return { text: `${names[v]} looked worse: ${bad.map(r => say(r, 'worse')).join('; ')}.`, strength: S.n < 30 ? 'weak' : 'clear' }
  return { text: `No clear winner. ${names[v]} helped in some runs and hurt in others.`, strength: 'none' }
}
export const at0 = (...a: Action[]): Timed[] => a.map(x => ({ t: START, a: x }))
/** First event where two logs stop matching. */
export function firstDivergence(a: Sim, b: Sim) { const n = Math.min(a.s.log.length, b.s.log.length); for (let i = 0; i < n; i++) { const x = a.s.log[i], y = b.s.log[i]; if (x.t !== y.t || x.text !== y.text) return { a: x, b: y, i } } return a.s.log.length !== b.s.log.length ? { a: a.s.log[n], b: b.s.log[n], i: n } : null }
/** Ease one constraint at a time on cloned runs. Approvals are never removed. */
export const CONSTRAINTS: { name: string; cfg?: Partial<Config>; decisions?: Action[]; note: string }[] = [
  { name: 'More ISRP design & development review time', decisions: [{ type: 'gate', gate: 'isrpdd', days: 999, mult: 1.5 }], note: 'External capacity. You can only ask for it.' }, { name: 'More ISRP production review time', decisions: [{ type: 'gate', gate: 'isrpprod', days: 999, mult: 1.5 }], note: 'External capacity. You can only ask for it.' },
  { name: 'Fewer preventable ISRP returns', decisions: [{ type: 'policy', patch: { precheck: true } }], note: 'Within your authority.' }, { name: 'Spare people help other teams', decisions: [{ type: 'policy', patch: { backlog: 'section' } }], note: 'Within your authority.' }, { name: 'Backups for scarce skills', decisions: [{ type: 'xtrain', skill: 'integration', mode: 'rehearsed' }, { type: 'xtrain', skill: 'gis', mode: 'rehearsed' }], note: 'Within your authority. Uses both people’s time.' },
  { name: 'Faster discovery of returned work', decisions: [{ type: 'policy', patch: { owners: true, written: true } }], note: 'Within your authority.' }, { name: 'Fewer jobs in progress per person', decisions: [{ type: 'policy', patch: { wip: 2 } }], note: 'Within your authority.' },
]
