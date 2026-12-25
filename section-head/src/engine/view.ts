import { DAY, fmtShort, workMinutes } from './calendar'
import type { Sim } from './engine'
import { isDelivery } from './metrics'
import { GATE_NAMES, STEP } from './process'
import type { Blocker, Case, Ev, Task } from './types'
// Everything the player sees goes through here. Hidden facts never reach charts, advice, logs or exports unless reveal is true.
export const visibleLog = (sim: Sim, reveal: boolean): Ev[] => reveal ? sim.s.log : sim.s.log.filter(e => e.vis === 'known' || e.revealedAt !== undefined)
export const unseen = (b: Blocker) => b.knownAt === undefined
export const visibleBlockers = (sim: Sim, reveal: boolean) => sim.s.blockers.filter(b => reveal || !unseen(b))
export function maskedStatus(sim: Sim, t: Task, reveal: boolean): { s: 'done' | 'working' | 'ready' | 'waiting' | 'blocked' | 'later' | 'paused'; label: string } {
  const b = sim.s.blockers.find(b => (b.taskId === t.id || sim.s.tasks[b.taskId]?.next === t.id) && b.resolvedAt === undefined)
  if (t.status === 'done') return { s: 'done', label: 'Done' }; if (sim.s.cases[t.caseId].heldUntil! > sim.s.t) return { s: 'paused', label: 'Paused by you' }
  if (t.status === 'returned' || t.status === 'hidden') return b && unseen(b) && !reveal ? { s: 'waiting', label: 'Submitted (last report)' } : { s: 'blocked', label: t.status === 'hidden' ? 'Needs an owner' : 'Waiting for our answer' }
  if (t.status === 'wait') return { s: 'waiting', label: t.slotAt ? `Slot ${fmtShort(t.slotAt)}` : 'Waiting for ' + (STEP[t.step]?.owner ?? 'decision') }
  if (t.status === 'ready') { const p = t.assignee && sim.person(t.assignee); return p ? p.cur?.task === t.id ? { s: 'working', label: p.name + ' is working on it' } : { s: 'ready', label: 'With ' + p.name + (t.spent ? ', paused' : ', not started') } : { s: 'ready', label: 'Ready, no one assigned' } }
  return { s: 'later', label: 'Not started' }
}
export const caseTasks = (sim: Sim, c: Case) => c.tasks.map(i => sim.s.tasks[i]).filter(t => t.status !== 'cancelled')
export function currentTasks(sim: Sim, c: Case, reveal: boolean) { return caseTasks(sim, c).filter(t => !['done', 'pending', 'cancelled'].includes(t.status) && (reveal || !(t.status === 'hidden' && sim.s.blockers.some(b => b.taskId === t.id && unseen(b))))) }
export function forecast(sim: Sim, c: Case) { return c.status === 'backlog' ? null : sim.estimateDays(c) }
export interface Flag { level: 'risk' | 'wait' | 'info'; caseId?: string; title: string; why: string; question: string }
export function flags(sim: Sim, reveal: boolean): Flag[] {
  const s = sim.s, cal = sim.cfg.cal, out: Flag[] = [], only = sim.cfg.fixture === 'thursday' && !s.cases.THU.demoReadyAt
  for (const id of s.order) {
    const c = s.cases[id]; if (only && id !== 'THU') continue; if (c.status !== 'active') continue
    const bl = visibleBlockers(sim, reveal).find(b => b.caseId === id && b.resolvedAt === undefined), overdue = c.due !== undefined && c.due < s.t, left = c.due !== undefined ? workMinutes(cal, s.t, c.due) / (cal.hours * 60) : 99, est = c.type === 'demo' ? 0 : sim.estimateDays(c)
    if (bl && bl.discoveredAt === undefined) out.push({ level: 'risk', caseId: id, title: `${c.name}: an answer is needed and no one owns it`, why: `${bl.category}. Waiting since ${fmtShort(bl.occurred)}.`, question: 'Who will answer this today, and when will we check?' })
    else if (overdue) out.push({ level: 'risk', caseId: id, title: `${c.name} is past its date`, why: `Committed for ${fmtShort(c.due!)}. Not ${c.type === 'demo' ? 'ready' : 'verified'} yet.`, question: 'What is stopping us, and who owns it?' })
    else if (c.type === 'demo') { const p = sim.progress(c); if (p.done < p.total) out.push({ level: 'wait', caseId: id, title: `${c.name}: ${p.done} of ${p.total} tasks done`, why: `Promised for ${fmtShort(c.due!)}. The remaining tasks may be the most important.`, question: 'What evidence would tell you the next task can start?' }) }
    else if (est > left && isDelivery(c)) out.push({ level: 'wait', caseId: id, title: `${c.name} may slip`, why: `About ${est} working days of steps left, ${Math.max(0, Math.round(left))} days to the date.`, question: 'What would you move, reduce or tell the sponsor now?' })
    else if (bl) out.push({ level: 'wait', caseId: id, title: `${c.name}: review comment being answered`, why: bl.category, question: 'Have we seen this comment before?' })
  }
  const old = s.order.map(i => s.cases[i]).filter(c => c.status === 'backlog' && s.t - c.created > 45 * DAY); if (!only && old.length) out.push({ level: 'info', caseId: old[0].id, title: `${old.length} older request${old.length > 1 ? 's' : ''} still waiting`, why: `${old[0].name} has waited ${Math.round((s.t - old[0].created) / DAY)} days.`, question: 'Should we do this, reduce it, or say no?' })
  const r = { risk: 0, wait: 1, info: 2 }; return out.sort((a, b) => r[a.level] - r[b.level] || (s.cases[a.caseId!].due ?? 0) - (s.cases[b.caseId!].due ?? 0))
}
export function nextDecision(t: Task) { return t.gate ? `${GATE_NAMES[t.gate]} decision` : STEP[t.step]?.name ?? t.name }
