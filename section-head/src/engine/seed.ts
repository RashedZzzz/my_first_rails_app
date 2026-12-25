import type { Case, CaseType, Person, Pid, Skill } from './types'
import { addWorkdays, START, type Cal } from './calendar'
// Entirely fictional staff. First names only, chosen for this game.
const N = 'Samir,Layla,Omar,Hana,Yusuf,Dana,Karim,Mira,Faris,Noor,Adel,Salma,Zain,Rania,Tariq,Leen,Hadi,Maya,Nabil,Sara,Idris,Amal,Jad,Reem,Bilal,Dina,Walid,Hala,Rami,Lina'.split(',')
const DEV: [Pid, Partial<Record<Skill, number>>, boolean?][] = [
  ['wave', { ai: 1, integration: .7, release: 1 }, true], ['wave', { ai: 1, web: .8 }], ['wave', { ai: .95, web: .8 }], ['wave', { ai: .9 }], ['wave', { ai: .9, web: .7 }], ['wave', { ai: .85, power: .7 }], ['wave', { ai: .85 }],
  ['bridge', { power: 1, sap: .9, release: 1 }, true], ['bridge', { power: 1, sap: .8 }], ['bridge', { power: .95 }], ['bridge', { power: .9, web: .7 }], ['bridge', { power: .9, web: .7 }], ['bridge', { power: .85, sap: .7 }],
  ['horizon', { gis: 1, integration: 1, web: .8 }, true], ['horizon', { gis: .7, web: .9 }], ['horizon', { sap: 1, web: .8 }], ['horizon', { sap: .9, power: .7 }], ['horizon', { web: 1, ai: .7 }], ['horizon', { web: .95, sap: .7 }], ['horizon', { web: .9 }],
  ['workshop', { web: 1, ai: .7 }, true], ['workshop', { web: 1, power: .8 }], ['workshop', { web: .95 }], ['workshop', { web: .9 }], ['workshop', { web: .85, power: .7 }],
]
export function makePeople(): Person[] {
  const P: Person[] = [], pids: Pid[] = ['wave', 'bridge', 'horizon', 'workshop']
  const mk = (id: string, role: Person['role'], team: Pid, skills: Person['skills'], goTo = false): Person => ({
    id, name: N[P.length], role, team, home: team, contract: P.length % 5 === 0 ? 'direct' : 'outsourced', skills, tested: [], goTo, assigned: [], cur: null, ver: 0, over: [], state: 'off', idleSince: 0,
    led: { direct: 0, rework: 0, support: 0, review: 0, meeting: 0, prep: 0, training: 0, switching: 0, admin: 0, unused: 0, leave: 0 }, sched: 0, extra: 0, extraWeek: 0, switches: 0, fatigue: 0, train: 0, debt: 0, leaves: [], done: 0, homeMin: 0, otherMin: 0,
  })
  P.push(mk('lead', 'lead', 'wave', { ai: .9, web: .9 }))
  pids.forEach((p, i) => P.push(mk('s' + (i + 1), 'sub', p, i === 3 ? { web: .9, release: 1 } : i === 0 ? { ai: .9 } : i === 1 ? { power: .9 } : { web: .9 })))
  DEV.forEach(([p, s, g], i) => P.push(mk('d' + (i + 1), 'dev', p, { ...s }, !!g)))
  return P
}
export interface SeedCase { id: string; name: string; p: Pid; type: CaseType; skill: Skill; h: number; stage: string; ageDays: number; sponsor: string; influence: number; value: number; frac?: number }
export const SEEDS: SeedCase[] = [
  { id: 'UC01', name: 'Leak report triage agent', p: 'wave', type: 'substantial', skill: 'ai', h: 420, stage: 'dev', ageDays: 62, sponsor: 'Water Operations', influence: .7, value: .8, frac: .5 },
  { id: 'UC02', name: 'Billing question assistant', p: 'wave', type: 'substantial', skill: 'ai', h: 500, stage: 'isrpdd', ageDays: 34, sponsor: 'Customer Service', influence: .6, value: .7 },
  { id: 'UC03', name: 'Meter appointment agent', p: 'wave', type: 'intermediate', skill: 'ai', h: 90, stage: 'unit', ageDays: 48, sponsor: 'Field Services', influence: .5, value: .5 },
  { id: 'UC04', name: 'Purchase request approvals', p: 'bridge', type: 'substantial', skill: 'power', h: 380, stage: 'dev', ageDays: 70, sponsor: 'Procurement', influence: .5, value: .6, frac: .65 },
  { id: 'UC05', name: 'Asset inspection forms', p: 'bridge', type: 'substantial', skill: 'power', h: 460, stage: 'isrpprod', ageDays: 96, sponsor: 'Asset Management', influence: .6, value: .7 },
  { id: 'UC06', name: 'Leave request migration', p: 'bridge', type: 'intermediate', skill: 'power', h: 70, stage: 'dev', ageDays: 30, sponsor: 'Human Resources', influence: .3, value: .4, frac: .3 },
  { id: 'UC07', name: 'Outage map integration', p: 'horizon', type: 'substantial', skill: 'gis', h: 440, stage: 'dev', ageDays: 58, sponsor: 'Network Operations', influence: .8, value: .9, frac: .4 },
  { id: 'UC08', name: 'Pipeline asset sync', p: 'horizon', type: 'substantial', skill: 'sap', h: 520, stage: 'ea', ageDays: 41, sponsor: 'Transformation Office', influence: .9, value: .8 },
  { id: 'UC09', name: 'Site visit planner', p: 'horizon', type: 'substantial', skill: 'web', h: 400, stage: 'uat', ageDays: 102, sponsor: 'Field Services', influence: .5, value: .6 },
  { id: 'UC10', name: 'Field crew dashboard', p: 'horizon', type: 'intermediate', skill: 'web', h: 110, stage: 'sdd', ageDays: 18, sponsor: 'Network Operations', influence: .6, value: .5 },
  { id: 'UC11', name: 'Contract reminder automation', p: 'workshop', type: 'intermediate', skill: 'web', h: 60, stage: 'tcoe', ageDays: 55, sponsor: 'Legal Services', influence: .3, value: .4 },
  { id: 'UC12', name: 'Lab sample tracker', p: 'workshop', type: 'substantial', skill: 'web', h: 360, stage: 'dev', ageDays: 50, sponsor: 'Water Quality', influence: .4, value: .7, frac: .55 },
  { id: 'UC13', name: 'Complaint summary agent', p: 'wave', type: 'intermediate', skill: 'ai', h: 80, stage: 'backlog', ageDays: 24, sponsor: 'Customer Service', influence: .4, value: .6 },
  { id: 'UC14', name: 'Vehicle request form', p: 'bridge', type: 'intermediate', skill: 'power', h: 50, stage: 'backlog', ageDays: 38, sponsor: 'Fleet Services', influence: .2, value: .3 },
  { id: 'UC15', name: 'Hydrant location service', p: 'horizon', type: 'substantial', skill: 'gis', h: 400, stage: 'backlog', ageDays: 12, sponsor: 'Transformation Office', influence: .9, value: .7 },
]
export const NAMES: Record<Pid, string[]> = {
  wave: ['Service reply agent', 'Move-in helper', 'Tariff explainer', 'Repair status agent', 'Email sorting agent', 'Knowledge answer agent'], bridge: ['Permit form', 'Safety checklist', 'Store issue form', 'Overtime request', 'Work order view', 'Travel request'],
  horizon: ['Valve map layer', 'Asset change sync', 'Crew location view', 'Planned works map', 'Network data check', 'Route planner'], workshop: ['Report automation', 'File clean-up tool', 'Reminder service', 'Dashboard refresh', 'Approval tracker', 'Data entry helper'],
}
export const SPONSORS = ['Water Operations', 'Customer Service', 'Field Services', 'Procurement', 'Asset Management', 'Network Operations', 'Transformation Office', 'Water Quality']
export const THU_TASKS: { n: number; name: string; done: boolean; sub: { step: string; name: string }[] }[] = [
  { n: 1, name: 'Business requirements signed', done: true, sub: [] }, { n: 2, name: 'Demo scope and script agreed', done: true, sub: [] }, { n: 3, name: 'SDD written', done: true, sub: [] }, { n: 4, name: 'SDD technically signed off', done: true, sub: [] },
  { n: 5, name: 'Solution architecture prepared', done: true, sub: [] }, { n: 6, name: 'ISRP design and development request submitted', done: true, sub: [] }, { n: 7, name: 'Fictional test data prepared', done: true, sub: [] }, { n: 8, name: 'UAT test cases written', done: true, sub: [] },
  { n: 9, name: 'Clearance and access package', done: false, sub: [{ step: 'clar', name: 'Answer data-access clarification (1 h)' }, { step: 'isrp', name: 'ISRP design and development decision' }, { step: 'eaT', name: 'Enterprise Architecture review (2 h)' }, { step: 'infraT', name: 'Infrastructure access (2 h)' }] },
  { n: 10, name: 'Working UAT demonstration package', done: false, sub: [{ step: 'build', name: 'Demo build (7 h)' }, { step: 'unitT', name: 'Unit tests (2 h)' }, { step: 'iuat', name: 'Internal UAT (3 h)' }] },
]
export const back = (cal: Cal, days: number) => { let t = START; for (let i = 0; i < days; i++) t = t - 1440; return addWorkdays(cal, t, 0) }
export const blankCase = (o: Partial<Case> & Pick<Case, 'id' | 'name' | 'portfolio' | 'type' | 'skill' | 'effortH' | 'created'>): Case => ({
  sponsor: 'Business unit', influence: .5, value: .5, urgent: false, channel: 'D2D', tickets: 1, dueHistory: [], scopeOrig: o.effortH, scopeNow: o.effortH, scopeRemoved: 0, deployedAt: [], version: 1, tasks: [], boost: 0, status: 'backlog', focal: false, missed: false, unregMin: 0, findings: [], extraPool: 0, checked: false, ...o,
})
