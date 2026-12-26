import type { Cal } from './calendar'
export const ENGINE_VERSION = '1.3.0'
export const DATA_VERSION = 1
export type Pid = 'wave' | 'bridge' | 'horizon' | 'workshop'
export type Skill = 'ai' | 'power' | 'sap' | 'gis' | 'web' | 'integration' | 'release'
export type GateId = 'business' | 'isrpdd' | 'ea' | 'infra' | 'isrpprod' | 'cab' | 'tcoe' | 'design'
export type Cat = 'direct' | 'rework' | 'support' | 'review' | 'meeting' | 'prep' | 'training' | 'switching' | 'admin' | 'unused' | 'leave'
export type CaseType = 'substantial' | 'intermediate' | 'small' | 'support' | 'patch' | 'demo'
export interface Meeting { id: string; name: string; minutes: number; prep: number; freq: 'daily' | 'weekly' | 'biweekly' | 'monthly'; dow: number; who: 'all' | 'leads' | 'devs'; decision: boolean }
export type Structure = 'project' | 'functional' | 'business' | 'product' | 'temporary' | 'pool' | 'squads' | 'platform' | 'matrix' | 'buildrun' | 'hybrid'
export interface Policy {
  structure: Structure; reserve: number; reserveMode: 'strict' | 'reclaim' | 'rotate'; improve: number; transformShare: number
  scoring: 'influence' | 'transparent'; dedupe: boolean; minDetails: boolean; readiness: boolean; wip: number; caseWip: number; owners: boolean; backlog: 'local' | 'section' | 'explicit'; escalateAfter: number
  meetings: Meeting[]; written: boolean; focusDays: number
  style: 'balanced' | 'delegate' | 'close'; coaching: boolean; recognition: boolean; spread: boolean; leaveHandover: boolean
  precheck: boolean; evidenceEarly: boolean; designPrep: boolean; peerReview: boolean; testAuto: boolean; checklist: boolean; incidentReview: boolean; docs: boolean
  ai: number; tool: 'none' | 'boards' | 'cicd' | 'knowledge' | 'monitoring'; toolAdoption: number; extraCap: number
  /** Safety margin leads add to a new date. Missing in older saves, which means none. */
  margin?: number
  /** Share of new non-urgent requests, lowest value first, that get a clear no at intake. Missing means none. */
  decline?: number
  /** Up to three small changes share one release slot. Missing means one change per slot. */
  bundle?: boolean
  /** Share of reporting and administration time that stops, for everyone. Missing means none. Without named owners, returned work is then noticed a day later. */
  lean?: number
}
export interface Config {
  cal: Cal; subLeads: number; demand: [number, number]; support: [number, number]; mix: [number, number, number]
  isrpBudget: number; isrpReview: [number, number, number]; isrpReturn: number; repeatShare: number; otherReview: [number, number]; otherReturn: number; routing: [number, number]; extDemand: number
  pullDays: number; switchMin: number; adminMin: number; leadMin: number; pUnit: number; pUat: number; pVerify: number
  benefitScale: number; aiSpeed: number; aiReviewLoad: number; aiDefect: number; behaviour: boolean
  rates: { lead: number; sub: number; dev: number; aiSeatMonth: number; toolSeatMonth: number; delayDay: number }
  /** Release slots in each Tuesday and Thursday window. Missing means 2. */
  slots?: number
  /** Longest time, in working days, before the team itself notices returned work. Missing means 5. */
  notice?: number
  policy: Policy; fixture: 'none' | 'thursday'; scenario?: string; setup: Action[]; focal?: string
}
export interface Person {
  id: string; name: string; role: 'lead' | 'sub' | 'dev'; team: Pid; home: Pid; contract: 'outsourced' | 'direct'
  skills: Partial<Record<Skill, number>>; tested: Skill[]; goTo: boolean
  assigned: string[]; cur: { task: string; start: number; sw: number; prod: number } | null; ver: number; last?: string
  over: { cat: Cat; from: number; to: number }[]; state: 'off' | 'over' | 'idle' | 'work' | 'leave'; idleSince: number
  led: Record<Cat, number>; sched: number; extra: number; extraWeek: number; switches: number; fatigue: number
  train: number; debt: number; leaves: [number, number][]; onboard?: { from: number; to: number; f: number }; returnAt?: number; mentorUntil?: number; done: number; homeMin: number; otherMin: number
}
export interface GateRec { attempt: number; version: number; submittedAt: number; arrivedAt?: number; reviewStart?: number; reviewMin?: number; decidedAt?: number; decision?: 'approved' | 'returned'; category?: string; repeat?: boolean; comment?: string }
export type TaskStatus = 'pending' | 'ready' | 'hidden' | 'wait' | 'returned' | 'done' | 'cancelled'
export interface Task {
  id: string; caseId: string; step: string; name: string; kind: 'work' | 'gate' | 'slot' | 'timer'; gate?: GateId; cat: Cat; skill?: Skill; role: 'dev' | 'sub' | 'release'
  effort: number; remain: number; status: TaskStatus; deps: string[]; assignee?: string; pin?: string; attempt: number; version: number; recs: GateRec[]; next?: string
  readyAt?: number; startAt?: number; doneAt?: number; slotAt?: number; ev?: number; boost: number; spent: number; workedAt: number; clearance?: boolean
}
export interface Case {
  id: string; name: string; portfolio: Pid; type: CaseType; parent?: string; sponsor: string; influence: number; value: number; urgent: boolean; skill: Skill; effortH: number
  created: number; channel: string; registeredAt?: number; tickets: number; acceptedAt?: number; startedAt?: number; due?: number; dueOriginal?: number; dueHistory: { t: number; from: number; to: number; why: string }[]
  scopeOrig: number; scopeNow: number; scopeRemoved: number; deployedAt: number[]; verifiedAt?: number; handoverAt?: number; version: number; tasks: string[]; boost: number
  status: 'backlog' | 'active' | 'verified' | 'closed' | 'cancelled'; heldUntil?: number; focal: boolean; missed: boolean; warned?: number; reported?: number; demoReadyAt?: number; unregMin: number; findings: string[]; extraPool: number; checked: boolean
}
export interface Blocker { id: string; taskId: string; caseId: string; occurred: number; category: string; knownAt?: number; discoveredAt?: number; resolvedAt?: number; how?: string; owner?: string; hidden: boolean }
export interface Ev { id: number; t: number; kind: string; actor: string; text: string; causes: number[]; refs: string[]; prev?: string; next?: string; hours?: number; cost?: number; vis: 'known' | 'hidden'; revealedAt?: number; evidence?: string; param?: string }
export interface Sample { t: number; active: number; backlog: number; verified: number; isrpdd: number; isrpprod: number; otherQ: number; overdue: number; idlePct: number; blocked: number }
export type Action =
  | { type: 'policy'; patch: Partial<Policy>; label?: string }
  | { type: 'leave'; person: string; days: number }
  | { type: 'move'; from: Pid; to: Pid; n: number; days: number; person?: string; protect?: boolean }
  | { type: 'inject'; spec: { id: string; name: string; portfolio: Pid; ctype: CaseType; effortH: number; dueDays: number; urgent?: boolean; sponsor?: string; stage?: string; informal?: boolean; skill?: Skill; influence?: number; parent?: string; pin?: string }; focal?: boolean }
  | { type: 'scope'; caseId: string; hours: number; mode: 'absorb' | 'change' | 'defer' | 'trade' }
  | { type: 'priority'; caseId: string; boost: number }
  | { type: 'renegotiate'; caseId: string; days: number }
  | { type: 'hold'; caseId?: string; portfolio?: Pid; days: number; keepContext?: boolean }
  | { type: 'xtrain'; skill: Skill; mode: 'none' | 'doc' | 'rehearsed' }
  | { type: 'replace'; person: string }
  | { type: 'onboard'; person: string; days: number; f: number }
  | { type: 'unblock'; person: string; hours: number }
  | { type: 'gate'; gate: GateId | 'isrp'; days: number; closed?: boolean; mult?: number }
  | { type: 'incident'; caseId?: string; hours: number }
  | { type: 'hours'; hours: number; days: number }
  | { type: 'inquire'; caseId: string; via: string }
  | { type: 'assign'; caseId: string; owner?: string; checkpoint?: boolean }
  | { type: 'status'; caseId: string }
  | { type: 'warn'; caseId: string; to: string }
  | { type: 'escalate'; caseId: string; to: string }
  | { type: 'addDev'; caseId: string }
  | { type: 'promise'; caseId: string; to: string; verified: boolean }
  | { type: 'talk'; to: string; intent: string; caseId?: string; text: string; delta: number; why: string }
  | { type: 'request'; what: string; to: string }
  | { type: 'org'; subs: number }
  | { type: 'extra'; caseId: string; hours: number }
  /** Time people give to something new, such as learning a habit or writing a report. */
  | { type: 'load'; minutes: number; who: 'leads' | 'all' }
  | { type: 'note'; text: string }
export interface Timed { t: number; a: Action }
export interface GateState { id: GateId; q: { task: string; at: number; min: number }[]; cur: { task: string; at: number; start: number; end: number; min: number } | null; reviewMin: number; served: number; closedUntil?: number; mult: number; multUntil?: number; waits: number[] }
export interface State {
  t: number; seed: number; people: Person[]; cases: Record<string, Case>; order: string[]; tasks: Record<string, Task>; gates: Record<GateId, GateState>
  log: Ev[]; evN: number; blockers: Blocker[]; samples: Sample[]; trust: Record<string, { v: number; hist: { t: number; d: number; why: string }[] }>
  slots: Record<number, string[]>; promises: { t: number; caseId: string; to: string; due: number; verified: boolean; state: 'open' | 'kept' | 'missed' }[]
  shMin: number; cash: number; policy: Policy; policyLog: { t: number; label: string }[]; aiStart?: number; testStart?: number; improveSince?: number; toolStart?: number; hoursOverride?: { until: number; hours: number }; focal?: string; triage: number; counters: Record<string, number>; checkpoints: { t: number; caseId: string; owner: string }[]
}
