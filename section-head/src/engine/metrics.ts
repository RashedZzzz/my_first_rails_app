import { closeAt, DAY, dayOf, START, workMinutes } from './calendar'
import type { Sim } from './engine'
import { isReady } from './engine'
import type { Case, Cat, Skill, State } from './types'
export const median = (a: number[]) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 }
export const pct = (a: number[], p: number) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * p, l = Math.floor(i); return b[l] + (b[Math.min(l + 1, b.length - 1)] - b[l]) * (i - l) }
export const isDelivery = (c: Case) => c.type === 'substantial' || c.type === 'intermediate' || c.type === 'small'
/** Union of intervals, so overlapping waits are never added twice. */
export function union(iv: [number, number][]) { let s = 0, end = -1; for (const [a, b] of [...iv].sort((x, y) => x[0] - y[0])) { if (b <= end) continue; s += b - Math.max(a, end); end = Math.max(end, b) } return s }
export function gateIntervals(s: State, c: Case): [number, number][] { const out: [number, number][] = []; for (const id of c.tasks) for (const r of s.tasks[id].recs) out.push([r.submittedAt, r.decidedAt ?? s.t]); return out }
export interface Metrics {
  arrivals: number; verified: number; verifiedBig: number; verifiedSmall: number; patches: number; demos: number; deployments: number; due: number; metRevised: number; metOriginal: number; attain: number | null; attainOriginal: number | null
  leadDays: number | null; leadN: number; fairLead: number | null; urgentH: number | null; urgentN: number; urgentOpen: number; discDays: number | null; discN: number; undiscovered: number; resolveDays: number | null
  firstPass: number | null; firstN: number; returns: number; hours: Record<Cat, number>; devHours: Record<Cat, number>; sched: number; util: number; meetingH: number; reworkH: number; overheadH: number; switches: number; extraH: number; plannedH: number
  unfinished: number; oldestDays: number; overdue: number; backlog: number; oldestBacklogDays: number; waitShare: number | null; flowEff: number | null; topShare: number; cover: Record<'gis' | 'integration' | 'release', number>; payroll: number; cash: number; imputed: number; delayCost: number
  focalDays: number | null; focalMet: number | null; scopeAdded: number; moved: number; unregH: number; gate: Record<string, { n: number; oldest: number; median: number | null; served: number; util: number }>
  isrpFixH: number; missedSlots: number
}
export function metrics(sim: Sim): Metrics {
  const s = sim.s, cal = sim.cfg.cal, all = s.order.map(i => s.cases[i]), D = all.filter(isDelivery), done = D.filter(c => c.verifiedAt && c.verifiedAt >= START), comm = D.filter(c => c.due !== undefined && c.due <= s.t && c.status !== 'cancelled'), commO = D.filter(c => c.dueOriginal !== undefined && c.dueOriginal <= s.t && c.status !== 'cancelled')
  const met = comm.filter(c => c.verifiedAt && c.verifiedAt <= c.due!).length, metO = commO.filter(c => c.verifiedAt && c.verifiedAt <= c.dueOriginal!).length, open = D.filter(c => !c.verifiedAt && c.status !== 'cancelled'), urg = all.filter(c => c.urgent && c.created >= START), urgD = urg.filter(c => isReady(c))
  const zero = () => ({ direct: 0, rework: 0, support: 0, review: 0, meeting: 0, prep: 0, training: 0, switching: 0, admin: 0, unused: 0, leave: 0 }) as Record<Cat, number>
  const hours = zero(), dev = zero(); let sched = 0, dSched = 0, sw = 0, ex = 0, pay = 0, imp = 0; const work: number[] = []
  for (const p of s.people) { const r = sim.cfg.rates[p.role]; sched += p.sched; pay += (p.sched / 60) * r; sw += p.switches; ex += p.extra; for (const k in p.led) { const v = p.led[k as Cat] / 60; hours[k as Cat] += v; if (p.role === 'dev') dev[k as Cat] += v; if (k !== 'unused' && k !== 'leave') imp += v * r } if (p.role === 'dev') { dSched += p.sched / 60; work.push(p.homeMin + p.otherMin) } }
  const top = work.sort((a, b) => b - a), tot = top.reduce((a, b) => a + b, 0), B = s.blockers.filter(b => b.occurred >= START), disc = B.filter(b => b.discoveredAt !== undefined), dd = (a: number, b: number) => workMinutes(cal, a, b) / (cal.hours * 60)
  const cov = (k: Skill) => s.people.filter(p => (p.skills[k] ?? 0) >= .8 || p.tested.includes(k)).length
  const el = done.map(c => { const e = workMinutes(cal, c.created, c.verifiedAt!); return { e, w: workOf(s, c), wait: union(gateIntervals(s, c).map(([a, b]) => [a, Math.min(b, c.verifiedAt!)] as [number, number])) / (c.verifiedAt! - c.created) } })
  const f = s.focal ? s.cases[s.focal] : undefined, fd = f ? f.demoReadyAt ?? f.verifiedAt : undefined, late = D.filter(c => c.due !== undefined).reduce((a, c) => a + Math.max(0, (c.verifiedAt ?? s.t) - c.due!) / DAY, 0)
  const gate: Metrics['gate'] = {}; for (const g of Object.values(s.gates)) { const wt = Object.values(s.tasks).filter(t => t.gate === g.id && t.status === 'wait').map(t => t.recs.at(-1)!.submittedAt); gate[g.id] = { n: wt.length, oldest: wt.length ? dd(Math.min(...wt), s.t) : 0, median: median(wt.map(w => dd(w, s.t))), served: g.served, util: s.t > START ? g.reviewMin / Math.max(1, (workMinutes(cal, START, s.t) * sim.cfg.isrpBudget) / 480) : 0 } }
  return {
    arrivals: s.counters.arrivals, verified: done.length, verifiedBig: done.filter(c => c.type !== 'small').length, verifiedSmall: done.filter(c => c.type === 'small').length, patches: all.filter(c => c.type === 'patch' && c.verifiedAt).length, demos: all.filter(c => c.demoReadyAt).length, deployments: all.reduce((a, c) => a + c.deployedAt.length, 0),
    due: comm.length, metRevised: met, metOriginal: metO, attain: comm.length ? met / comm.length : null, attainOriginal: commO.length ? metO / commO.length : null,
    leadDays: median(done.map(c => (c.verifiedAt! - c.created) / DAY)), leadN: done.length, fairLead: D.length ? D.reduce((a, c) => a + ((c.verifiedAt ?? s.t) - Math.max(c.created, START)) / DAY, 0) / D.length : null,
    urgentH: median(urgD.map(c => workMinutes(cal, c.created, (c.verifiedAt ?? c.demoReadyAt)!) / 60)), urgentN: urgD.length, urgentOpen: urg.length - urgD.length, discDays: median(disc.map(b => dd(b.occurred, b.discoveredAt!))), discN: disc.length, undiscovered: B.length - disc.length, resolveDays: median(B.filter(b => b.resolvedAt).map(b => dd(b.occurred, b.resolvedAt!))),
    firstPass: s.counters.isrpSub ? firstPass(s) : null, firstN: firstN(s), returns: s.counters.returns, hours, devHours: dev, sched: sched / 60, util: sched ? 1 - hours.unused / Math.max(1, sched / 60 - hours.leave) : 0, meetingH: hours.meeting, reworkH: hours.rework, overheadH: hours.meeting + hours.prep + hours.training + hours.admin, switches: sw, extraH: ex / 60,
    plannedH: D.filter(c => c.type !== 'small').reduce((a, c) => a + c.tasks.reduce((x, i) => { const t = s.tasks[i]; return x + (t.doneAt === undefined || t.doneAt >= START ? t.spent : 0) }, 0), 0) / 60,
    unfinished: open.length, oldestDays: open.length ? Math.max(...open.map(c => (s.t - c.created) / DAY)) : 0, overdue: open.filter(c => c.due !== undefined && c.due < s.t).length, backlog: open.filter(c => c.status === 'backlog').length, oldestBacklogDays: Math.max(0, ...open.filter(c => c.status === 'backlog').map(c => (s.t - c.created) / DAY)),
    waitShare: el.length ? el.reduce((a, x) => a + x.wait, 0) / el.length : null, flowEff: el.length ? median(el.map(x => Math.min(1, x.w / Math.max(1, x.e)))) : null, topShare: tot ? top.slice(0, 5).reduce((a, b) => a + b, 0) / tot : 0, cover: { gis: cov('gis'), integration: cov('integration'), release: cov('release') },
    payroll: pay, cash: s.cash, imputed: imp, delayCost: late * sim.cfg.rates.delayDay, focalDays: f && fd ? (fd - START) / DAY : null, focalMet: f ? (fd && f.due && fd <= f.due ? 1 : 0) : null,
    scopeAdded: all.reduce((a, c) => a + c.scopeNow - c.scopeOrig, 0), moved: all.reduce((a, c) => a + c.dueHistory.length, 0), unregH: all.reduce((a, c) => a + c.unregMin, 0) / 60, gate, isrpFixH: Object.values(s.tasks).filter(t => t.step === 'reply' && t.name.includes('ISRP')).reduce((a, t) => a + t.spent, 0) / 60, missedSlots: s.counters.missedSlots,
  }
}
const isrpDecided = (s: State) => Object.values(s.tasks).filter(t => (t.gate === 'isrpdd' || t.gate === 'isrpprod') && t.recs[0]?.decidedAt && t.recs[0].decidedAt >= START)
const firstN = (s: State) => isrpDecided(s).length
const firstPass = (s: State) => { const L = isrpDecided(s); return L.length ? L.filter(t => t.recs[0].decision === 'approved').length / L.length : null }
export const workOf = (s: State, c: Case) => c.tasks.reduce((a, i) => a + s.tasks[i].spent, 0)
/** Every person's scheduled time equals the sum of disjoint categories plus the part of today not yet used. */
export const reconcile = (sim: Sim) => { const s = sim.s, end = closeAt(s.hoursOverride && s.t < s.hoursOverride.until ? { ...sim.cfg.cal, hours: s.hoursOverride.hours } : sim.cfg.cal, dayOf(s.t)); return s.people.map(p => { const from = p.state === 'work' ? p.cur!.start : p.state === 'idle' ? p.idleSince : p.state === 'over' ? (p.over.at(-1)?.to ?? s.t) : end, rest = Math.max(0, end - from); return { id: p.id, sched: p.sched, rest, sum: Object.values(p.led).reduce((a, b) => a + b, 0) + rest } }) }
