import type { Config, Meeting, Pid, Policy, Structure } from './types'
export const PORTFOLIOS: Record<Pid, { name: string; full: string; color: string; desc: string }> = {
  wave: { name: 'Wave', full: 'Wave · Agentic service delivery', color: '#008f80', desc: 'AI agents for customer and field service' },
  bridge: { name: 'Bridge', full: 'Bridge · Neptune to Power Apps', color: '#b4622d', desc: 'Legacy SAP Neptune migration' },
  horizon: { name: 'Horizon', full: 'Horizon · Transformation with GIS and SAP', color: '#5b5bb0', desc: 'Transformation programme use cases' },
  workshop: { name: 'Workshop', full: 'Workshop · Automation and support', color: '#a08312', desc: 'Departmental automation and production support' },
}
export const PIDS: Pid[] = ['wave', 'bridge', 'horizon', 'workshop']
export const STATUS_MEETING: Meeting = { id: 'status', name: 'Weekly status meeting', minutes: 30, prep: 10, freq: 'weekly', dow: 0, who: 'leads', decision: false }
export const STRUCTURES: Record<Structure, { name: string; pool: boolean; handoff: number; coord: number; reviewPool: boolean; note: string }> = {
  project: { name: 'Project teams (current)', pool: false, handoff: 0, coord: 0, reviewPool: false, note: 'Home team first. Others help only when home is full.' },
  functional: { name: 'Functional specialties', pool: true, handoff: 45, coord: 5, reviewPool: true, note: 'Shared skills and review, but a handover on every task.' },
  business: { name: 'Business-aligned teams', pool: false, handoff: 0, coord: 5, reviewPool: false, note: 'Close to sponsors, little sharing.' },
  product: { name: 'Product ownership', pool: false, handoff: 0, coord: 8, reviewPool: false, note: 'One owner per product, more owner time.' },
  temporary: { name: 'Temporary squads', pool: true, handoff: 20, coord: 10, reviewPool: false, note: 'Flexible, with repeated set-up cost.' },
  pool: { name: 'Shared pool', pool: true, handoff: 30, coord: 5, reviewPool: true, note: 'Anyone qualified takes the next task. Context is lost more often.' },
  squads: { name: 'Cross-functional squads', pool: true, handoff: 10, coord: 12, reviewPool: true, note: 'Mixed skills together, with more coordination.' },
  platform: { name: 'Platform team', pool: false, handoff: 15, coord: 8, reviewPool: true, note: 'Shared components, with requests to the platform team.' },
  matrix: { name: 'Matrix', pool: true, handoff: 15, coord: 18, reviewPool: true, note: 'Two lines of direction, highest coordination.' },
  buildrun: { name: 'Separate build and run', pool: false, handoff: 25, coord: 5, reviewPool: false, note: 'Protects build, adds a handover to run.' },
  hybrid: { name: 'Hybrid: projects plus shared review', pool: false, handoff: 5, coord: 6, reviewPool: true, note: 'Home teams stay; technical review is shared.' },
}
export const basePolicy = (): Policy => ({
  structure: 'project', reserve: 0, reserveMode: 'reclaim', improve: 0, transformShare: 0, scoring: 'influence', dedupe: false, minDetails: false, readiness: false, wip: 3, caseWip: 30, owners: false, backlog: 'local', escalateAfter: 0,
  meetings: [{ ...STATUS_MEETING }], written: false, focusDays: 0, style: 'balanced', coaching: false, recognition: false, spread: false, leaveHandover: false,
  precheck: false, evidenceEarly: false, designPrep: false, peerReview: false, testAuto: false, checklist: false, incidentReview: false, docs: false, ai: 0, tool: 'none', toolAdoption: 0, extraCap: 120,
})
export const baseConfig = (): Config => ({
  cal: { open: 540, hours: 8, holidays: [], workdays: [0, 1, 2, 3, 4] }, subLeads: 4, demand: [1, 5], support: [3, 8], mix: [.5, .25, .25],
  isrpBudget: 240, isrpReview: [120, 240, 480], isrpReturn: .2, repeatShare: .5, otherReview: [60, 240], otherReturn: .1, routing: [1, 3], extDemand: 0,
  pullDays: 30, switchMin: 15, adminMin: 45, leadMin: 150, pUnit: .15, pUat: .2, pVerify: .08, benefitScale: 1, aiSpeed: .2, aiReviewLoad: .25, aiDefect: .1, behaviour: true,
  rates: { lead: 260, sub: 210, dev: 150, aiSeatMonth: 150, toolSeatMonth: 90, delayDay: 0 }, policy: basePolicy(), fixture: 'none', setup: [],
})
export const thursdayConfig = (): Config => ({ ...baseConfig(), fixture: 'thursday', scenario: 'thursday', focal: 'THU' })
export function validateConfig(c: Config): string[] {
  const e: string[] = [], r = (n: string, v: number, a: number, b: number) => { if (!(v >= a && v <= b)) e.push(`${n} must be between ${a} and ${b}`) }
  r('Requests per week (low)', c.demand[0], 0, 20); r('Requests per week (high)', c.demand[1], c.demand[0], 20); r('Switch cost', c.switchMin, 0, 45); r('ISRP daily review minutes', c.isrpBudget, 30, 480)
  r('ISRP return probability', c.isrpReturn, 0, .9); r('Active assignments', c.policy.wip, 1, 6); r('Reserve', c.policy.reserve, 0, .5); r('Sub-leads', c.subLeads, 3, 5); r('Benefit scale', c.benefitScale, 0, 2); r('Working hours', c.cal.hours, 4, 10)
  r('Preventable share', c.repeatShare, 0, 1); r('External demand', c.extDemand, 0, 10); r('AI adoption', c.policy.ai, 0, 1); r('Working days', c.cal.workdays.length, 1, 7); r('Safety margin', c.policy.margin ?? 0, -.5, 1); r('Requests turned away', c.policy.decline ?? 0, 0, .6); r('Reporting time stopped', c.policy.lean ?? 0, 0, .8); r('Release slots per window', c.slots ?? 2, 1, 6); r('Days before returned work is noticed', c.notice ?? 5, 1, 40)
  return e
}
