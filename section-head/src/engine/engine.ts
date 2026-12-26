import { addWork, addWorkdays, clampWork, closeAt, DAY, dayOf, dowOf, fmtShort, isWork, nextWorkday, openAt, START, WEEK } from './calendar'
import { PIDS, STRUCTURES } from './config'
import { DOWNSTREAM, FINDINGS, GATE_NAMES, pathFor, STEP } from './process'
import { draw, intBetween, triangular } from './rng'
import { blankCase, makePeople, NAMES, SEEDS, SPONSORS } from './seed'
import type { Action, Blocker, Case, CaseType, Cat, Config, Ev, GateId, GateRec, Person, Pid, Policy, Skill, State, Task, Timed } from './types'

/** Order at one timestamp: calendar, finishing work, day close, gates, arrivals, discovery, allocation, then the player's decision (whose effects are then allocated). */
export const PRIO = { cal: 0, work: 1, close: 2, gate: 3, arrive: 4, discover: 5, alloc: 6, action: 9 } as const
interface HE { t: number; p: number; n: number; f: string; a?: any; b?: any }
class Heap {
  h: HE[] = []
  less(a: HE, b: HE) { return a.t !== b.t ? a.t < b.t : a.p !== b.p ? a.p < b.p : a.n < b.n }
  push(e: HE) { const h = this.h; h.push(e); let i = h.length - 1; while (i) { const j = (i - 1) >> 1; if (!this.less(h[i], h[j])) break;[h[i], h[j]] = [h[j], h[i]]; i = j } }
  pop() { const h = this.h, r = h[0], l = h.pop()!; if (h.length) { h[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && this.less(h[c + 1], h[c])) c++; if (!this.less(h[c], h[i])) break;[h[i], h[c]] = [h[c], h[i]]; i = c } } return r }
}
const GATES: GateId[] = ['business', 'isrpdd', 'ea', 'infra', 'isrpprod', 'cab', 'tcoe', 'design']
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

export class Sim {
  s: State; decisions: Timed[]; private heap = new Heap(); private n = 0; private ready = new Set<string>(); private allocAt = -1; private pm = new Map<string, Person>(); private reserveIds = new Set<string>(); private aiIds = new Set<string>()
  constructor(public cfg: Config, public seed: number, decisions: Timed[] = [], public lite = false) {
    this.cfg = structuredClone(cfg); this.decisions = structuredClone(decisions).sort((a, b) => a.t - b.t)
    const gate = (id: GateId) => ({ id, q: [], cur: null, reviewMin: 0, served: 0, mult: 1, waits: [] })
    this.s = { t: START, seed, people: makePeople(), cases: {}, order: [], tasks: {}, gates: Object.fromEntries(GATES.map(g => [g, gate(g)])) as any, log: [], evN: 0, blockers: [], samples: [], trust: { senior: { v: 60, hist: [] }, sponsor: { v: 60, hist: [] }, partner: { v: 55, hist: [] }, lead: { v: 65, hist: [] }, vp: { v: 55, hist: [] } }, slots: {}, promises: [], shMin: 0, cash: 0, policy: structuredClone(this.cfg.policy), policyLog: [], triage: 0, counters: { arrivals: 0, urgent: 0, duplicates: 0, late: 0, unitFail: 0, uatFail: 0, verifyFail: 0, returns: 0, avoided: 0, missedSlots: 0, raised: 0, corrMin: 0, isrpSub: 0, isrpFirst: 0 }, checkpoints: [] }
    this.s.people.forEach(p => this.pm.set(p.id, p))
    if (this.cfg.subLeads !== 4) this.setSubs(this.cfg.subLeads)
    this.seedCases()
    if (this.cfg.fixture === 'thursday') this.seedThursday()
    this.refreshReserve(); this.refreshAi()
    this.at(START, PRIO.cal, 'week', 26); this.at(START, PRIO.cal, 'day', 26 * 7)
    this.cfg.setup.forEach(a => this.at(START, PRIO.arrive, 'setup', a))
    this.decisions.forEach(d => this.at(d.t, PRIO.action, 'act', d.a))
    this.runTo(START) // Monday 09:00 is always fully set up before the player can act
  }
  // ---------- plumbing
  at(t: number, p: number, f: string, a?: any, b?: any) { if (t < this.s.t) t = this.s.t; this.heap.push({ t, p, n: this.n++, f, a, b }) }
  ev(kind: string, text: string, refs: string[], o: Partial<Ev> = {}): number {
    const id = ++this.s.evN; if (this.lite) return id
    this.s.log.push({ id, t: this.s.t, kind, actor: 'System', text, refs, vis: 'known', ...o, causes: (o.causes ?? []).filter(Boolean) }); return id
  }
  runTo(t: number) { while (this.heap.h.length && this.heap.h[0].t <= t) { const e = this.heap.pop(); this.s.t = Math.max(this.s.t, e.t); (this as any)['on_' + e.f](e.a, e.b) } this.s.t = Math.max(this.s.t, t); return this }
  peek() { return this.heap.h[0]?.t ?? Infinity }
  /** Apply a player decision now and record it so the run can be replayed exactly. */
  decide(a: Action) { const d = { t: this.s.t, a: structuredClone(a) }; this.decisions.push(d); this.on_act(d.a); this.runTo(this.s.t) }
  private get c() { return this.s.hoursOverride && this.s.t < this.s.hoursOverride.until ? { ...this.cfg.cal, hours: this.s.hoursOverride.hours } : this.cfg.cal }
  private eff(x: number) { return clamp(1 - x * this.cfg.benefitScale, .05, 1) }
  private u(stream: string, e: string | number, a = 0) { return draw(this.seed, stream, e, a) }
  person(id: string) { return this.pm.get(id)! }
  isLeave(p: Person, d = dayOf(this.s.t)) { return p.leaves.some(l => d >= l[0] && d <= l[1]) }
  private fixtureStaff(p: Person) { return this.cfg.fixture === 'thursday' && (p.id === 's1' || p.id === 'd1') && !this.s.cases.THU?.demoReadyAt }
  trust(who: string, d: number, why: string) { if (!this.cfg.behaviour) return; const x = this.s.trust[who] ?? (this.s.trust[who] = { v: 55, hist: [] }); const v = clamp(x.v + d, 0, 100); x.hist.push({ t: this.s.t, d: v - x.v, why }); x.v = v }

  // ---------- building cases
  private mkTasks(c: Case, ids: string[], v: number, first?: string) {
    const E = c.effortH * 60, out: Task[] = []
    const mk = (step: string, n = '', o: Partial<Task> = {}): Task => {
      const S = STEP[step], t: Task = { id: `${c.id}:${step}${n}:v${v}`, caseId: c.id, step, name: S.name + (n ? ` part ${n}` : ''), kind: S.kind, gate: S.gate, cat: step === 'sddsign' || step === 'review' ? 'review' : step === 'register' ? 'prep' : c.type === 'patch' ? 'support' : 'direct', role: S.role, skill: S.role === 'dev' ? c.skill : undefined, effort: 0, remain: 0, status: 'pending', deps: [], attempt: 1, version: v, recs: [], boost: 0, spent: 0, workedAt: 0, ...o }
      if (S.kind === 'work' && !o.effort) { const min = (S.min ?? 0) * (c.type === 'small' || c.type === 'patch' ? .5 : 1); t.effort = Math.round(Math.max(min, (S.share ?? 0) * E)) }
      if (step === 'deploy' && c.type !== 'substantial') { t.role = 'dev'; t.skill = c.skill } else if (step === 'deploy') t.skill = 'release'
      t.remain = t.effort; return t
    }
    const path = pathFor(c.type)
    for (const s of ids) {
      if (s === 'fix') { out.push({ id: `${c.id}:fix:v${v}`, caseId: c.id, step: 'fix', name: 'Resolve support request', kind: 'work', cat: 'support', skill: c.skill, role: 'dev', effort: E, remain: E, status: 'pending', deps: [], attempt: 1, version: v, recs: [], boost: 0, spent: 0, workedAt: 0 }); continue }
      let deps = STEP[s].deps.filter(d => path.includes(d)); if (s === 'dev' && !deps.length) deps = ['register'] // small changes and patches: prepare after registration
      if (s === 'dev' && c.type === 'substantial') {
        const w = [.18, .18, .16], integ = c.portfolio === 'horizon' || c.portfolio === 'bridge'
        for (const ch of ['A', 'B']) w.forEach((x, i) => { const last = ch === 'B' && i === 2; out.push(mk('dev', `${ch}${i + 1}`, { effort: Math.round(E * (last ? .12 : x)), deps: i ? [`${c.id}:dev${ch}${i}:v${v}`] : deps.map(d => `${c.id}:${d}:v${v}`), ...(last && integ ? { skill: 'integration' as Skill, name: 'Critical integration' } : {}) })) })
      } else {
        const t = mk(s, '', s === 'dev' ? { effort: Math.round(E) } : {})
        t.deps = deps.flatMap(d => d === 'dev' && c.type === 'substantial' ? ['devA3', 'devB3'].map(x => `${c.id}:${x}:v${v}`) : [`${c.id}:${d}:v${v}`]).filter(d => !first || ids.includes(d.split(':')[1]))
        if (first && s === ids[0]) t.deps = [first]
        out.push(t)
      }
    }
    out.forEach(t => { this.s.tasks[t.id] = t; c.tasks.push(t.id) }); return out
  }
  private addCase(c: Case) { this.s.cases[c.id] = c; this.s.order.push(c.id) }
  /** Mark everything before a step as finished with ordered past dates, then activate that step. */
  private fastForward(c: Case, stage: string, from: number, now: number, frac = 0) {
    const path = pathFor(c.type), cut = path.indexOf(stage), T = c.tasks.map(i => this.s.tasks[i]); let i = 0; const past = T.filter(t => path.indexOf(t.step) < cut || (stage === 'tcoe' && t.step === 'design'))
    for (const t of past) { i++; t.status = 'done'; t.remain = 0; t.spent = t.effort; t.doneAt = Math.min(now - 60, clampWork(this.cfg.cal, from + ((now - from) * i) / (past.length + 1))); t.startAt = t.doneAt - Math.min(t.effort, 400); if (t.kind === 'gate') t.recs.push({ attempt: 1, version: 1, submittedAt: t.doneAt - 2 * DAY, arrivedAt: t.doneAt - DAY, reviewStart: t.doneAt - 120, reviewMin: 120, decidedAt: t.doneAt, decision: 'approved' }) }
    if (stage === 'dev') { const total = c.type === 'substantial' ? 6 : 1, k = Math.floor(frac * total); const dv = T.filter(t => t.step === 'dev').sort((a, b) => a.id.slice(-4, -3) < b.id.slice(-4, -3) ? -1 : 1); if (total === 1) { dv[0].remain = dv[0].effort * (1 - frac); dv[0].spent = dv[0].effort * frac } else dv.slice(0, k).forEach(t => { t.status = 'done'; t.remain = 0; t.spent = t.effort; t.doneAt = now - 60 }) }
    c.registeredAt ??= from; c.acceptedAt ??= from; c.startedAt ??= from; c.status = 'active'
    T.filter(t => t.status === 'pending' && t.deps.every(d => this.s.tasks[d].status === 'done')).forEach(t => this.activate(t, t.kind === 'gate' ? now - DAY * 3 : now))
  }
  estimateDays(c: Case) {
    let e = 0, g = 0; for (const id of c.tasks) { const t = this.s.tasks[id]; if (t.status === 'done' || t.status === 'cancelled') continue; if (t.kind === 'gate') g += t.step === 'tcoe' || t.step === 'design' ? 0 : 3.5; else if (t.kind === 'slot') g += 3; else e += t.remain }
    return Math.max(3, Math.round((e / (c.type === 'substantial' ? 600 : 300) + g) * .95)) // optimistic lead estimate, held constant for every policy
  }
  private commit(c: Case) { c.due = closeAt(this.cfg.cal, dayOf(addWorkdays(this.cfg.cal, this.s.t, Math.round(this.estimateDays(c) * (1 + (this.s.policy.margin ?? 0)))))); c.dueOriginal ??= c.due }
  private seedCases() {
    for (const x of SEEDS) {
      const created = clampWork(this.cfg.cal, START - x.ageDays * DAY), c = blankCase({ id: x.id, name: x.name, portfolio: x.p, type: x.type, skill: x.skill, effortH: x.h, created, sponsor: x.sponsor, influence: x.influence, value: x.value, registeredAt: created + DAY })
      this.addCase(c); this.mkTasks(c, pathFor(c.type), 1)
      if (x.stage !== 'backlog') { this.fastForward(c, x.stage, created + DAY, START - 60, x.frac); this.commit(c); if (x.id === 'UC11') c.due = closeAt(this.cfg.cal, dayOf(START) + 4) }
      c.dueOriginal = c.due; c.reported = this.progress(c).done
    }
  }
  private seedThursday() {
    const c = blankCase({ id: 'THU', name: 'Water-service agent demo', portfolio: 'wave', type: 'demo', skill: 'ai', effortH: 12, created: START - 28 * DAY, sponsor: 'Customer Service', influence: .8, value: .8, focal: true, status: 'active', registeredAt: START - 27 * DAY, acceptedAt: START - 26 * DAY, startedAt: START - 26 * DAY, due: START + 3 * DAY + 6 * 60, dueOriginal: START + 3 * DAY + 6 * 60, reported: 8 })
    this.addCase(c); this.s.focal = 'THU'
    const add = (step: string, name: string, o: Partial<Task>) => { const t: Task = { id: `THU:${step}`, caseId: 'THU', step, name, kind: 'work', cat: 'direct', role: 'dev', skill: 'ai', effort: 0, remain: 0, status: 'pending', deps: [], attempt: 1, version: 1, recs: [], boost: 0, spent: 0, workedAt: 0, ...o }; t.remain = t.status === 'done' ? 0 : t.effort; this.s.tasks[t.id] = t; c.tasks.push(t.id); return t }
    for (let i = 1; i <= 8; i++) add('T' + i, '', { status: 'done', doneAt: START - (24 - i * 2) * DAY + 240 })
    const fri = START - 3 * DAY + 300 // Friday 14:00
    add('clar', 'Answer data-access clarification', { effort: 60, status: 'hidden', role: 'sub', skill: undefined, cat: 'rework', pin: 's1', next: 'THU:isrp' })
    add('isrp', 'ISRP design and development decision', { kind: 'gate', gate: 'isrpdd', status: 'returned', clearance: true, recs: [{ attempt: 1, version: 1, submittedAt: START - 5 * DAY, arrivedAt: START - 4 * DAY, reviewStart: fri - 120, reviewMin: 120, decidedAt: fri, decision: 'returned', category: 'Data access justification', repeat: true, comment: 'Explain why the agent needs read access to service history.' }] })
    add('eaT', 'Enterprise Architecture review', { kind: 'timer', effort: 120, deps: ['THU:isrp'] }); add('infraT', 'Infrastructure access', { kind: 'timer', effort: 120, deps: ['THU:eaT'] })
    add('build', 'Demo build', { effort: 420, deps: ['THU:infraT'], pin: 'd1' }); add('unitT', 'Demo unit tests', { effort: 120, deps: ['THU:build'], pin: 'd1' }); add('iuat', 'Internal UAT', { effort: 180, deps: ['THU:unitT'], pin: 'd1' })
    this.s.blockers.push({ id: 'B-THU', taskId: 'THU:clar', caseId: 'THU', occurred: fri, category: 'Data access justification', hidden: true, owner: undefined })
    const t0 = this.s.t; this.s.t = fri; const e = this.ev('gate', 'ISRP asked for a data-access clarification on the demo. The sub-lead saw it. The Friday report did not mention it.', ['THU', 'THU:isrp'], { actor: 'ISRP reviewer', vis: 'hidden', evidence: 'Review history, item 1', prev: 'in review', next: 'waiting on team' }); this.s.t = t0
    this.s.tasks['THU:isrp'].ev = e
    this.at(openAt(this.cfg.cal, dayOf(START) + 1), PRIO.discover, 'discover', 'B-THU', 'Sub-lead’s own follow-up on Tuesday (fixture setting)')
    this.at(c.due!, PRIO.arrive, 'due', 'THU')
  }
  progress(c: Case) { // one stable counting level: workflow steps (or the ten demo tasks)
    if (c.id === 'THU') { const d = (s: string[]) => s.every(x => this.s.tasks['THU:' + x].status === 'done'); return { done: 8 + (d(['clar', 'isrp', 'eaT', 'infraT']) ? 1 : 0) + (d(['build', 'unitT', 'iuat']) ? 1 : 0), total: 10 } }
    return stepProgress(this.s, c)
  }

  // ---------- calendar
  on_week(w: number) {
    const t0 = w * WEEK; this.at(t0 + WEEK, PRIO.cal, 'week', w + 1)
    const c = this.cfg, days = [0, 1, 2, 3, 4, 5, 6].filter(d => isWork(c.cal, w * 7 + d)); if (!days.length) return
    const when = (k: string) => { const d = days[Math.floor(this.u('arrDay', k) * days.length)]; return openAt(c.cal, w * 7 + d) + 30 + Math.floor(this.u('arrMin', k) * (c.cal.hours * 60 - 60)) }
    const n = intBetween(this.u('arrN', w), c.demand[0], c.demand[1]); for (let i = 0; i < n; i++) { const k = `R${w - 25}-${i + 1}`; this.at(when(k), PRIO.arrive, 'arrive', k) }
    const m = intBetween(this.u('supN', w), c.support[0], c.support[1]); for (let i = 0; i < m; i++) { const k = `S${w - 25}-${i + 1}`; this.at(when(k), PRIO.arrive, 'support', k) }
    for (let i = 0; i < c.extDemand; i++) for (const g of ['isrpdd', 'isrpprod'] as GateId[]) { const k = `X${w}-${i}-${g}`; this.at(when(k), PRIO.gate, 'gateArrive', g, 'bg:' + k) }
    this.s.people.forEach(p => { p.extraWeek = 0; if (c.behaviour) p.fatigue = clamp(p.fatigue - .05, 0, 1) })
    const P = this.s.policy
    if (P.reserveMode === 'rotate' && P.reserve) this.refreshReserve(w)
    this.s.cash += (P.ai * this.devs().length * c.rates.aiSeatMonth + P.toolAdoption * (P.tool === 'none' ? 0 : 1) * this.devs().length * c.rates.toolSeatMonth) / 4.33
    if (w > 26) { for (const id of this.s.order) { const x = this.s.cases[id]; if (x.status === 'active') x.reported = this.progress(x).done } this.ev('report', 'Weekly report issued. It shows what was recorded, not what was missed.', [], { actor: 'Project sub-leads', evidence: 'Weekly tracker' }) }
  }
  private devs() { return this.s.people.filter(p => p.role === 'dev') }
  private refreshReserve(w = 0) {
    const D = this.devs(), P = this.s.policy, n = Math.round(D.length * P.reserve); this.reserveIds.clear()
    for (let i = 0; i < n; i++) this.reserveIds.add(D[(Math.floor((i * D.length) / n) + (P.reserveMode === 'rotate' ? w : 2)) % D.length].id)
    if (P.reserveMode === 'strict') for (const id of this.reserveIds) { const p = this.person(id); for (const k of [...p.assigned]) if (!this.isUrgent(this.s.tasks[k]) && !this.s.tasks[k].pin) this.unassign(p, k) }
  }
  private refreshAi() { const D = this.devs(); this.aiIds = new Set(D.map(p => p.id).sort((a, b) => draw(7, 'ai', a) - draw(7, 'ai', b)).slice(0, Math.round(D.length * this.s.policy.ai))) }
  isReserve(id: string) { return this.reserveIds.has(id) }
  private focus(dow: number) { return (this.s.policy.focusDays >= 1 && dow === 2) || (this.s.policy.focusDays >= 2 && dow === 3) }
  meetingsOn(d: number, p?: Person) {
    const dow = dowOf(d), wk = Math.floor(d / 7)
    return this.s.policy.meetings.filter(m => {
      if (p && ((m.who === 'leads' && p.role === 'dev') || (m.who === 'devs' && p.role !== 'dev'))) return false
      if (m.freq === 'daily') return !this.focus(dow)
      const md = this.focus(m.dow) ? 0 : m.dow; return md === dow && (m.freq === 'weekly' || (m.freq === 'biweekly' && wk % 2 === 0) || (m.freq === 'monthly' && wk % 4 === 0))
    })
  }
  on_day(d: number) {
    this.at((d + 1) * DAY, PRIO.cal, 'day', d + 1); const cal = this.c; if (!isWork(cal, d)) { for (const m of this.s.policy.meetings) if (m.freq === 'weekly' && m.dow === dowOf(d)) { const L = this.s.people.filter(p => !(m.who === 'leads' && p.role === 'dev') && !(m.who === 'devs' && p.role !== 'dev')); L.forEach(p => { p.extra += m.minutes }); this.ev('extra', `${m.name} held on a non-working day as an explicit exception: ${L.length} people × ${m.minutes} min of extra hours.`, [], { hours: (L.length * m.minutes) / 60 }); this.at(openAt(cal, d) + m.minutes, PRIO.discover, 'meeting', m, d) } return }
    const open = Math.max(openAt(cal, d), this.s.t); if (this.s.t < open) { this.at(open, PRIO.cal, 'open', d); return } this.on_open(d)
  }
  on_open(d: number) {
    const cal = this.c, s = this.s, P = s.policy, H = cal.hours * 60, dow = dowOf(d), st = STRUCTURES[P.structure], open = s.t
    s.shMin += 0
    for (const p of s.people) {
      if (p.returnAt !== undefined && s.t >= p.returnAt) { this.changeTeam(p, p.home, 'Temporary move ended'); p.returnAt = undefined }
      p.sched += H; p.over = []; p.ver++
      if (this.isLeave(p, d)) { p.led.leave += H; p.state = 'leave'; continue }
      let left = H, at = open; const add = (cat: Cat, m: number) => { m = Math.round(Math.min(m, left)); if (m > 0) { p.led[cat] += m; p.over.push({ cat, from: at, to: at + m }); at += m; left -= m } return Math.max(0, m) }
      if (!this.fixtureStaff(p)) {
        const ms = this.meetingsOn(d, p)
        add('meeting', ms.reduce((a, m) => a + m.minutes, 0) + st.coord)
        add('admin', (this.cfg.adminMin + (p.role === 'lead' ? this.cfg.leadMin * 1.6 : p.role === 'sub' ? this.cfg.leadMin : 0)) * (1 - (P.lean ?? 0)) + (P.style === 'close' ? (p.role === 'dev' ? 10 : 20) : P.style === 'delegate' && p.role === 'sub' ? 10 : 0) + (P.tool !== 'none' ? 5 * P.toolAdoption : 0) + (P.owners && p.role !== 'dev' ? 10 : 0) + (P.recognition && p.role === 'sub' && dow === 3 ? 10 : 0) + (s.trust.senior.v < 40 && p.role !== 'dev' ? 15 : 0))
        let prep = ms.reduce((a, m) => a + m.prep, 0) + (P.written && (dow === 1 || dow === 3) && p.role !== 'lead' ? 10 : 0) + (P.precheck && dow === 0 && p.role === 'sub' ? 15 : 0) + (P.testAuto && dow === 0 && p.role === 'dev' ? 5 : 0) + (P.backlog === 'explicit' && p.role === 'sub' ? 10 : 0)
        if (p.role === 'lead') { prep += s.triage; s.triage = 0 }
        const debt = Math.min(p.debt, 180); p.debt -= debt; add('prep', prep + debt)
        const tr = Math.min(p.train, 150); p.train -= tr
        add('training', tr + P.improve * H + (P.coaching && dow === 1 && p.role !== 'lead' ? 30 : 0) + (p.mentorUntil && s.t < p.mentorUntil ? 30 : 0))
      }
      p.state = 'over'; this.at(at, PRIO.work, 'free', p.id, p.ver)
    }
    this.at(open + H, PRIO.close, 'close', d)
    for (const m of this.meetingsOn(d)) { this.at(open + m.minutes, PRIO.discover, 'meeting', m, d); const k = s.people.filter(p => !this.isLeave(p, d) && !(m.who === 'leads' && p.role === 'dev') && !(m.who === 'devs' && p.role !== 'dev')).length; this.ev('meeting', `${m.name}: ${k} people × ${m.minutes} min.`, [], { actor: 'Section', hours: (k * (m.minutes + m.prep)) / 60, param: 'Meetings' }) }
    if (P.written && (dow === 1 || dow === 3)) this.at(open + 60, PRIO.discover, 'written', d)
    if (P.escalateAfter) for (const b of s.blockers) if (b.discoveredAt === undefined && s.t - b.occurred > P.escalateAfter * DAY) this.at(open + 30, PRIO.discover, 'discover', b.id, 'Escalation threshold')
    for (const id of s.order) { const c = s.cases[id]; if (c.type !== 'demo' && c.due !== undefined && c.due < s.t && !c.missed && (c.status === 'active' || c.status === 'backlog')) this.miss(c) }
    for (const pr of s.promises) if (pr.state === 'open') { const c = s.cases[pr.caseId]; if (isReady(c)) { pr.state = 'kept'; this.trust(pr.to, 4, `Commitment on ${c.name} was kept`) } else if (s.t > pr.due) { pr.state = 'missed'; this.trust(pr.to, pr.verified ? -4 : -8, `Promised date for ${c.name} passed${pr.verified ? '' : '; it had not been verified'}`) } }
    this.accept(); this.reqAlloc()
  }
  private miss(c: Case) {
    c.missed = true; this.s.counters.late++; const soft = c.warned !== undefined
    this.ev('missed', `${c.name} passed its committed date without ${c.type === 'demo' ? 'a working demo' : 'verified delivery'}.`, [c.id], { actor: 'Calendar', causes: [this.lastEv(c)] })
    this.trust('sponsor', soft ? -2 : -5, `Missed date on ${c.name}${soft ? ', after an early warning' : ' with no early warning'}`); this.trust('senior', soft ? -1 : -3, `Missed date on ${c.name}${soft ? ', flagged early' : ', a surprise'}`)
  }
  private lastEv(c: Case) { let e = 0; for (const t of c.tasks) e = Math.max(e, this.s.tasks[t].ev ?? 0); return e }
  on_due(id: string) { const c = this.s.cases[id]; if (c.demoReadyAt || c.missed) return; if (c.due! > this.s.t) { this.at(c.due!, PRIO.arrive, 'due', id); return } this.miss(c) }
  on_free(id: string, v: number) { const p = this.person(id); if (p.ver !== v) return; p.state = 'idle'; p.idleSince = this.s.t; this.reqAlloc() }
  on_close() {
    const s = this.s, P = s.policy
    for (const p of s.people) {
      if (p.cur) this.stop(p); if (p.state === 'idle') p.led.unused += s.t - p.idleSince; if (p.state !== 'leave') p.state = 'off'; p.ver++
      const cand = p.assigned.map(k => s.tasks[k]).find(k => k.status === 'ready' && !k.pin && !this.fixtureStaff(p) && (s.cases[k.caseId].extraPool > 0 || (p.goTo && this.isUrgent(k) && k.kind === 'work')))
      if (cand && P.extraCap > p.extraWeek && this.u('willing', p.id + dayOf(s.t)) < .6) { const m = Math.min(120, P.extraCap - p.extraWeek, Math.ceil(cand.remain)); p.extra += m; p.extraWeek += m; cand.remain -= m * .9; cand.spent += m; const c = s.cases[cand.caseId]; c.extraPool = Math.max(0, c.extraPool - m); if (this.cfg.behaviour) p.fatigue = clamp(p.fatigue + .04, 0, 1); this.ev('extra', `${p.name} worked ${m} extra minutes on ${c.name}.`, [c.id, p.id], { actor: p.name, hours: m / 60 }); if (cand.remain <= .01) this.complete(cand, p) }
    }
    if (!this.lite || dowOf(dayOf(s.t)) === 4) this.sample()
  }
  private sample() {
    const s = this.s; let active = 0, backlog = 0, verified = 0, overdue = 0, blocked = 0; for (const id of s.order) { const c = s.cases[id]; if (c.type === 'support' || c.type === 'demo') continue; if (c.status === 'active') { active++; if (c.due! < s.t) overdue++ } else if (c.status === 'backlog') backlog++; if (c.verifiedAt) verified++ }
    for (const id in s.tasks) { const t = s.tasks[id].status; if (t === 'wait' || t === 'returned' || t === 'hidden') blocked++ }
    const q = (g: GateId) => s.gates[g].q.length + (s.gates[g].cur ? 1 : 0); let u = 0, a = 0; for (const p of s.people) { u += p.led.unused; a += p.sched - p.led.leave }
    s.samples.push({ t: s.t, active, backlog, verified, isrpdd: q('isrpdd'), isrpprod: q('isrpprod'), otherQ: q('ea') + q('infra') + q('cab') + q('tcoe') + q('design'), overdue, blocked, idlePct: a ? u / a : 0 })
  }

  // ---------- demand
  on_arrive(k: string) {
    const c = this.cfg, u = (x: string) => this.u(x, k), p = PIDS[Math.floor(u('port') * 4)], m = u('mix'), type: CaseType = m < c.mix[0] ? 'small' : m < c.mix[0] + c.mix[1] ? 'intermediate' : 'substantial'
    const h = type === 'small' ? 2 + u('size') * 14 : type === 'intermediate' ? 24 + u('size') * 96 : triangular(u('size'), 30, 50, 85) * 10
    const sk: Record<Pid, Skill[]> = { wave: ['ai', 'ai', 'web'], bridge: ['power', 'power', 'sap'], horizon: ['sap', 'gis', 'web'], workshop: ['web', 'web', 'web'] }, inf = u('chan') < .5, ch = ['email', 'chat', 'call', 'meeting', 'direct to lead', 'verbal'][Math.floor(u('chan2') * 6)]
    if ((this.s.policy.decline ?? 0) > u('val') && !(u('urg') < (type === 'small' ? .3 : .08))) { this.s.triage += 45; this.s.counters.declined = (this.s.counters.declined ?? 0) + 1; this.trust('sponsor', -.5, 'A request was turned away with a reason'); this.ev('decline', `Request turned away at intake: ${NAMES[p][Math.floor(u('name') * 6)]} ${k.slice(1)} (${type}). The sponsor was told why.`, [], { actor: 'Main technical lead', hours: .75, param: 'Lowest-value requests get a clear no' }); return }
    const lag = this.s.policy.minDetails ? Math.floor(u('lag') * 2) : Math.floor(u('lag') * 6), t = this.s.t, x = blankCase({ id: k, name: NAMES[p][Math.floor(u('name') * 6)] + (type === 'small' ? ' change' : '') + ' ' + k.slice(1), portfolio: p, type, skill: sk[p][Math.floor(u('skill') * 3)], effortH: Math.round(h * 10) / 10, created: t, channel: inf ? ch : 'D2D', sponsor: SPONSORS[Math.floor(u('spon') * 8)], influence: u('infl'), value: u('val'), urgent: u('urg') < (type === 'small' ? .3 : .08) })
    if (type === 'small') { const par = this.s.order.map(i => this.s.cases[i]).find(o => o.portfolio === p && (o.type === 'substantial' || o.type === 'intermediate')); x.parent = par?.id }
    x.registeredAt = inf ? addWorkdays(c.cal, t, lag) : t; x.unregMin = inf ? lag * 30 : 0; this.s.triage += (inf ? lag * 6 : 0) + (this.s.policy.minDetails ? 20 : 30); this.addCase(x); this.mkTasks(x, pathFor(type), 1); this.s.counters.arrivals++; if (x.urgent) this.s.counters.urgent++
    const e = this.ev('arrival', `New request: ${x.name} (${type}, by ${x.channel})${x.urgent ? ', urgent' : ''}.`, [k], { actor: x.sponsor, evidence: inf ? 'Message, not yet registered' : 'D2D entry' }); this.s.tasks[x.tasks[0]].ev = e
    if (inf && u('dup') < .3) this.at(x.registeredAt + 60, PRIO.arrive, 'dup', k)
    if (x.urgent) this.accept()
  }
  on_dup(k: string) { const c = this.s.cases[k]; c.tickets++; this.s.counters.duplicates++; if (!this.s.policy.dedupe) this.s.triage += 45; this.ev('duplicate', `A second ticket for ${c.name} was linked to the original request. It still counts once.`, [k], { actor: 'Intake desk' }) }
  on_support(k: string) {
    const u = (x: string) => this.u(x, k), p = PIDS[u('port') < .5 ? 3 : Math.floor(u('port2') * 4)], h = (1 + u('size') * 7) * (this.s.policy.docs ? this.eff(.15) : 1) * (this.s.policy.incidentReview ? this.eff(.1) : 1) * (this.s.policy.tool === 'monitoring' ? this.eff(.15 * this.s.policy.toolAdoption) : 1), x = blankCase({ id: k, name: 'Support request ' + k.slice(1), portfolio: p, type: 'support', skill: p === 'wave' ? 'ai' : p === 'bridge' ? 'power' : 'web', effortH: h, created: this.s.t, urgent: true, status: 'active', acceptedAt: this.s.t, registeredAt: this.s.t, channel: 'support' })
    if (this.s.policy.incidentReview) this.s.triage += 15
    this.addCase(x); this.mkTasks(x, ['fix'], 1); this.ev('arrival', `Support request for ${p}: about ${h.toFixed(1)} h.`, [k], { actor: 'Operations' }); this.activate(this.s.tasks[x.tasks[0]])
  }
  score(c: Case) {
    const age = clamp((this.s.t - c.created) / (30 * DAY), 0, 1), P = this.s.policy, tr = P.transformShare && (c.portfolio === 'horizon' || c.portfolio === 'wave') ? P.transformShare : 0
    if (P.scoring === 'transparent') { const slack = c.due ? clamp(1 - (c.due - this.s.t) / (20 * DAY), 0, 1) : .3; return c.value * .3 + (c.urgent ? .25 : 0) + .1 + clamp(1 - c.effortH / 500, 0, 1) * .1 + age * .15 + slack * .1 + c.boost + tr }
    return c.influence * .5 + this.u('mood', c.id, Math.floor(this.s.t / WEEK)) * .5 + (c.urgent ? .3 : 0) + c.boost + tr // inconsistent, but reproducible
  }
  /** The lead pulls work when capacity opens: queued build work per home developer must be under pullDays, and active cases under the cap. */
  private accept() {
    const s = this.s; if (dayOf(s.t) === dayOf(START)) { for (const id of s.order) { const c = s.cases[id]; if (c.status === 'backlog' && c.urgent) this.start(c) } return } // pipeline review starts Tuesday
    let big = 0, small = 0; const wait: Case[] = [], load: Record<string, number> = { wave: 0, bridge: 0, horizon: 0, workshop: 0 }, ppl: Record<string, number> = { wave: 0, bridge: 0, horizon: 0, workshop: 0 }
    const pooled = STRUCTURES[s.policy.structure].pool || s.policy.backlog !== 'local', hrs = (c: Case) => { let m = 0; for (const k of c.tasks) { const t = s.tasks[k]; if (t.role === 'dev' && t.status !== 'done' && t.status !== 'cancelled') m += t.remain } return m }
    for (const p of s.people) if (p.role === 'dev' && !this.isLeave(p) && !(this.reserveIds.has(p.id) && s.policy.reserveMode === 'strict')) ppl[p.team] += p.onboard && s.t < p.onboard.to ? .7 : 1
    for (const id of s.order) { const c = s.cases[id]; if (c.status === 'active' && !(c.heldUntil! > s.t)) { if (c.type !== 'support') load[c.portfolio] += hrs(c); if (c.type === 'small') small++; else if (c.type !== 'support' && c.type !== 'demo' && c.type !== 'patch') big++ } else if (c.status === 'backlog' && !(c.heldUntil! > s.t)) wait.push(c) }
    if (!wait.length) return
    wait.sort((a, b) => this.score(b) - this.score(a) || (a.id < b.id ? -1 : 1))
    const days = (p: Pid) => pooled ? PIDS.reduce((a, x) => a + load[x], 0) / (360 * Math.max(1, PIDS.reduce((a, x) => a + ppl[x], 0))) : load[p] / (360 * Math.max(1, ppl[p]))
    for (const c of wait) { const sm = c.type === 'small' || c.type === 'patch'; if (!c.urgent && !sm && (big >= s.policy.caseWip || days(c.portfolio) > this.cfg.pullDays)) continue; if (!c.urgent && sm && small >= 14) continue; sm ? small++ : big++; load[c.portfolio] += hrs(c); this.start(c) }
  }
  private start(c: Case) { c.status = 'active'; c.acceptedAt = this.s.t; this.commit(c); const e = this.ev('commit', `${c.name} accepted. Lead committed to ${fmtShort(c.due!)}.`, [c.id], { actor: 'Main technical lead', causes: [this.s.tasks[c.tasks[0]].ev ?? 0], prev: 'waiting for capacity', next: 'active' }); const t = this.s.tasks[c.tasks[0]]; t.ev = e; this.activate(t) }

  // ---------- tasks
  private activate(t: Task, at = this.s.t) {
    if (t.status === 'done' || t.status === 'cancelled') return; const s = this.s, c = s.cases[t.caseId], P = s.policy
    if (t.step === 'dev' || t.step === 'build') this.assertClear(c, t)
    if (t.kind === 'work') {
      if (t.step === 'review') t.remain *= 1 + P.ai * this.cfg.aiReviewLoad
      if (t.step === 'dev' && P.peerReview) t.remain *= 1.03
      if (t.step === 'sdd' && P.designPrep) t.remain *= 1.1
      if (t.step === 'req' && P.readiness) t.remain += 120
      if (t.step === 'unit' && P.testAuto && s.testStart && s.t > s.testStart) t.remain *= this.eff(.4)
      if (t.step === 'deploy' && P.checklist) t.remain += 60
      if (t.step === 'deploy' && P.bundle && (c.type === 'small' || c.type === 'patch')) t.remain += 30
      if (t.step === 'handover' && P.docs) t.remain += 120
      t.status = 'ready'; t.readyAt = at; c.startedAt ??= at; this.ready.add(t.id); this.reqAlloc()
    } else if (t.kind === 'timer') { t.status = 'wait'; t.readyAt = at; t.startAt = at; this.at(addWork(this.cfg.cal, at, t.effort), PRIO.gate, 'timer', t.id) }
    else if (t.kind === 'slot') this.book(t)
    else this.submit(t, at)
  }
  /** Hard control: development can never start before its clearances. */
  private assertClear(c: Case, t: Task) { for (const d of t.deps) if (this.s.tasks[d].status !== 'done') throw new Error(`Gate skipped: ${t.id} needs ${d}`) }
  on_timer(id: string) { const t = this.s.tasks[id]; this.ev('gate', `${t.name} finished for ${this.s.cases[t.caseId].name}.`, [t.caseId, id], { actor: t.name, causes: [t.ev ?? 0], next: 'done' }); this.complete(t) }
  private reqAlloc() { if (this.allocAt !== this.s.t) { this.allocAt = this.s.t; this.at(this.s.t, PRIO.alloc, 'alloc') } }
  isUrgent(t: Task) { const c = this.s.cases[t.caseId]; return c.urgent || t.step === 'deploy' || t.step === 'verify' || !!t.pin }
  private held(t: Task) { return this.s.cases[t.caseId].heldUntil! > this.s.t }
  private qualified(p: Person, t: Task) {
    if (t.pin) return p.id === t.pin; if (this.isLeave(p)) return false
    if (t.role === 'sub') return p.role === 'sub' || p.role === 'lead'
    if (t.role === 'release') return (p.skills.release ?? 0) > 0
    return p.role === 'dev' && (p.skills[t.skill!] ?? 0) >= .4
  }
  on_alloc() {
    const s = this.s, P = s.policy, st = STRUCTURES[P.structure], pool = st.pool || P.backlog !== 'local'
    this.allocAt = -1
    if (this.ready.size) {
      const list = [...this.ready].map(i => s.tasks[i]).filter(t => !this.held(t)); const key = new Map(list.map(t => [t.id, (this.isUrgent(t) ? 10 : 0) + (t.cat === 'rework' && P.owners ? 2 : 0) + t.boost + this.score(s.cases[t.caseId])]))
      list.sort((a, b) => key.get(b.id)! - key.get(a.id)! || (a.id < b.id ? -1 : 1))
      const urgentWaiting = list.some(t => this.isUrgent(t))
      for (const t of list) {
        const c = s.cases[t.caseId], urg = this.isUrgent(t); let best: Person | null = null, bc = 1e9
        for (const p of s.people) {
          if (!this.qualified(p, t)) continue; const res = this.reserveIds.has(p.id)
          if (!t.pin) {
            if (p.assigned.length >= P.wip + (urg ? 1 : 0) + (t.role === 'sub' ? 3 : 0)) continue
            if (res && !urg && !(P.reserveMode !== 'strict' && c.type === 'small' && !urgentWaiting)) continue
          }
          const home = p.team === c.portfolio
          if (t.role === 'sub' && !home && !st.reviewPool && s.people.some(q => q.role === 'sub' && q.team === c.portfolio && !this.isLeave(q))) continue
          let k = p.assigned.length * 10 + (home ? 0 : pool ? 1 : 25) - (t.skill ? (p.skills[t.skill] ?? 0) * 4 : 0) + (p.role === 'lead' ? 30 : 0)
          if (urg && t.role === 'dev') k += res ? -40 : P.reserve ? 5 : p.goTo ? (P.spread ? 6 : -12) : 0
          if (k < bc) { bc = k; best = p }
        }
        if (!best) continue; const p = best
        this.ready.delete(t.id); t.assignee = p.id; p.assigned.push(t.id); if (p.team !== c.portfolio && t.role === 'dev') t.remain += st.handoff + (P.backlog === 'section' ? 15 : 0); else if (st.pool && st.handoff && t.role === 'dev' && t.step === 'dev') t.remain += st.handoff * .5
        const cur = p.cur && s.tasks[p.cur.task]
        if (cur && p.state === 'work' && (t.pin || t.step === 'deploy' || (this.reserveIds.has(p.id) && urg && !this.isUrgent(cur)))) { this.stop(p); if (p.cur === null) { p.state = 'idle'; p.idleSince = s.t } }
      }
    }
    for (const p of s.people) if (p.state === 'idle') this.next(p)
  }
  private next(p: Person) {
    const s = this.s; let best: Task | null = null, bk = 1e18; const focus = this.focus(dowOf(dayOf(s.t))), strict = this.reserveIds.has(p.id) && s.policy.reserveMode === 'strict'
    for (const id of p.assigned) { const t = s.tasks[id]; if (t.status !== 'ready' || this.held(t)) continue; const u = this.isUrgent(t); if (strict && !u) continue; const k = (t.pin ? -4e9 : t.step === 'deploy' ? -3e9 : u ? -2e9 : 0) + (focus && t.id === p.last ? -1e9 : 0) + t.workedAt - t.boost * 1e6; if (k < bk) { bk = k; best = t } }
    if (!best) return; const t = best, end = closeAt(this.c, dayOf(s.t)), lastT = p.last ? s.tasks[p.last] : null
    const sw = !t.pin && lastT && lastT.id !== t.id && lastT.assignee === p.id && lastT.status === 'ready' ? this.cfg.switchMin : 0, prod = this.prod(p, t), left = end - s.t; if (left <= sw) return
    const dur = Math.min(sw + Math.max(1, Math.ceil(t.remain / prod - 1e-6)), t.pin || focus ? 1e9 : 240 + sw, left)
    p.led.unused += s.t - p.idleSince; p.state = 'work'; p.cur = { task: t.id, start: s.t, sw, prod }; p.ver++; if (sw) p.switches++
    if (t.startAt === undefined) { t.startAt = s.t; if (t.step !== 'fix' || !this.lite) t.ev = this.ev('start', `${p.name} started: ${t.name} for ${s.cases[t.caseId].name}.`, [t.caseId, t.id, p.id], { actor: p.name, causes: [t.ev ?? 0], prev: 'ready', next: 'active' }) }
    this.at(s.t + dur, PRIO.work, 'workEnd', p.id, p.ver)
  }
  prod(p: Person, t: Task) {
    if (t.pin) return 1; const P = this.s.policy, s = this.s, b = this.cfg.benefitScale; let f = t.role === 'dev' ? p.skills[t.skill!] ?? .5 : 1
    if (p.onboard) f *= s.t >= p.onboard.to ? 1 : p.onboard.f + ((1 - p.onboard.f) * (s.t - p.onboard.from)) / (p.onboard.to - p.onboard.from)
    if (this.cfg.behaviour) f *= 1 - .15 * p.fatigue
    if ((t.step === 'dev' || t.step === 'unit') && this.aiIds.has(p.id) && s.aiStart !== undefined && s.t >= s.aiStart && p.train <= 0) f *= 1 + this.cfg.aiSpeed * b
    if (P.tool === 'cicd' && s.toolStart && s.t > s.toolStart && (t.step === 'unit' || t.step === 'uatdep' || t.step === 'deploy')) f *= 1 + .1 * P.toolAdoption * b
    if (P.tool === 'knowledge' && s.toolStart && s.t > s.toolStart) f *= 1 + .02 * P.toolAdoption * b
    if (P.coaching && s.improveSince && s.t > s.improveSince + 28 * DAY) f *= 1 + .03 * b
    return clamp(f, .3, 1.4)
  }
  private stop(p: Person) {
    const s = this.s, k = p.cur!; p.cur = null; p.ver++; const el = s.t - k.start, sw = Math.min(el, k.sw), w = el - sw, t = s.tasks[k.task]; p.led.switching += sw; p.led[t.cat] += w; t.spent += w; t.remain -= w * k.prod; t.workedAt = s.t; p.last = t.id
    if (s.cases[t.caseId].portfolio === p.home) p.homeMin += w; else p.otherMin += w
    if (t.step === 'corr') s.counters.corrMin += w; p.state = 'idle'; p.idleSince = s.t
    if (t.remain <= .01) this.complete(t, p); this.reqAlloc()
  }
  on_workEnd(id: string, v: number) { const p = this.person(id); if (p.ver === v && p.cur) this.stop(p) } // stale versions ignored
  private unassign(p: Person, k: string) { const t = this.s.tasks[k]; if (p.cur?.task === k) this.stop(p); if (t.status === 'done') return; p.assigned = p.assigned.filter(x => x !== k); t.assignee = undefined; if (t.status === 'ready') this.ready.add(k) }
  private complete(t: Task, p?: Person) {
    const s = this.s, c = s.cases[t.caseId]; t.status = 'done'; t.remain = 0; t.doneAt = s.t; this.ready.delete(t.id)
    if (t.assignee) { const q = this.person(t.assignee); q.assigned = q.assigned.filter(x => x !== t.id); q.done++; if (t.skill && this.cfg.behaviour && t.role === 'dev' && q.skills[t.skill]) q.skills[t.skill] = Math.min(1.1, q.skills[t.skill]! + Math.min(.01, t.effort / 60000)) }
    if (t.kind === 'work') t.ev = this.ev('done', `${t.name} finished for ${c.name}.`, [c.id, t.id], { actor: p?.name ?? 'Team', causes: [t.ev ?? 0], prev: 'active', next: 'done', hours: t.spent / 60, evidence: STEP[t.step]?.evidence })
    const b = s.blockers.find(b => b.taskId === t.id && b.resolvedAt === undefined); if (b) b.resolvedAt = s.t
    const k = `${t.id}`
    if (t.step === 'unit' && this.u('unit', k, t.attempt) < s0(this.cfg.pUnit * (1 + s.policy.ai * this.cfg.aiDefect) * (s.policy.peerReview ? this.eff(.2) : 1) * this.improveF())) { s.counters.unitFail++; this.correct(c, t, [t], .06, 'Unit test failure: linked correction created'); return }
    if (t.step === 'verify') {
      if (this.u('verify', k) < s0(this.cfg.pVerify * (s.policy.checklist ? this.eff(.4) : 1))) return this.failedRelease(c, t)
      c.verifiedAt = s.t; c.status = 'verified'; t.ev = this.ev('verified', `${c.name} is verified in production. This is reported delivery (100%). Handover is still a separate duty.`, [c.id], { actor: 'Developer', causes: [t.ev!], evidence: 'Verification record' }); if (!c.missed) this.trust('sponsor', 2, `${c.name} delivered on its committed date`)
    }
    if (t.step === 'deploy') { c.deployedAt.push(s.t) }
    if (t.step === 'handover' || t.step === 'fix') { c.handoverAt = s.t; c.status = 'closed'; if (t.step === 'handover') { t.ev = this.ev('handover', `${c.name} handed over to the two receiving owners.`, [c.id], { causes: [t.ev!], actor: 'Receiving owners' }) } else c.verifiedAt = s.t; this.accept() }
    if (t.step === 'iuat') { c.demoReadyAt = s.t; c.status = 'closed'; this.ev('demo', `The UAT demo is ready. This is a demo milestone, not a production release.`, [c.id], { actor: 'Developer', causes: [t.ev!] }); this.trust('sponsor', c.missed ? 1 : 4, c.missed ? 'Demo arrived late' : 'Demo ready before the promised time') }
    if (t.next) { const n = s.tasks[t.next]; if (n.ev === undefined || t.ev! > n.ev) n.ev = t.ev; if (n.step === 'isrp') this.thuResubmit(n); else this.activate(n) }
    for (const id of c.tasks) { const d = s.tasks[id]; if (d.status === 'pending' && d.deps.includes(t.id) && d.deps.every(x => s.tasks[x].status === 'done')) { d.ev = t.ev; this.activate(d) } }
  }
  private improveF() { const s = this.s; if (!s.policy.improve || !s.improveSince) return 1; return this.eff(clamp((s.t - s.improveSince) / (56 * DAY), 0, 1) * s.policy.improve * 1.5) }
  private correct(c: Case, from: Task, reset: Task[], share: number, why: string) {
    for (const r of reset) { r.status = 'pending'; r.remain = r.effort * .5; r.attempt++; r.doneAt = undefined; r.assignee = undefined; r.startAt = undefined }
    const e = clamp(c.effortH * 60 * share, 60, 1440) * (.6 + .8 * this.u('corr', from.id, from.attempt)), id = `${c.id}:corr:${from.step}${from.attempt}:v${from.version}`
    const t: Task = { id, caseId: c.id, step: 'corr', name: 'Correct findings', kind: 'work', cat: 'rework', skill: c.skill, role: 'dev', effort: e, remain: e, status: 'pending', deps: [], attempt: 1, version: from.version, recs: [], next: reset[0].id, boost: .5, spent: 0, workedAt: 0 }
    t.ev = this.ev('rework', `${why} for ${c.name}. Only affected evidence is reopened: ${reset.map(r => r.name).join(', ')}.`, [c.id, id], { causes: [from.ev ?? 0], actor: 'Quality check' }); this.s.tasks[id] = t; c.tasks.push(id); this.activate(t)
  }
  private failedRelease(c: Case, t: Task) {
    const s = this.s; s.counters.verifyFail++; c.version++; const e = this.ev('release-failed', `Verification failed for ${c.name}. Named default recovery: roll back, prepare a fix, re-enter at unit testing and repeat every downstream gate.`, [c.id], { causes: [t.ev!], actor: 'Verification' })
    for (const id of c.tasks) if (s.tasks[id].step === 'handover' && s.tasks[id].status !== 'done') s.tasks[id].status = 'cancelled'
    const v = c.version, id = `${c.id}:prep:v${v}`, m = clamp(c.effortH * 3, 120, 1200), f: Task = { id, caseId: c.id, step: 'corr', name: `Prepare fix for version ${v}`, kind: 'work', cat: 'rework', skill: c.skill, role: 'dev', effort: m, remain: m, status: 'pending', deps: [], attempt: 1, version: v, recs: [], boost: 1, spent: 0, workedAt: 0, ev: e }
    s.tasks[id] = f; c.tasks.push(id); this.mkTasks(c, DOWNSTREAM, v, id); this.activate(f)
  }

  // ---------- gates
  private submit(t: Task, at = this.s.t) {
    const s = this.s, P = s.policy, isrp = t.gate === 'isrpdd' || t.gate === 'isrpprod', sub = s.people.find(p => p.role === 'sub' && p.team === s.cases[t.caseId].portfolio) ?? this.person('lead')
    if (isrp && P.precheck) { sub.debt += 60; at = addWork(this.cfg.cal, at, 60) } if (P.evidenceEarly && t.step === 'cab') sub.debt += 90
    if (isrp) { s.counters.isrpSub += t.attempt === 1 ? 1 : 0 }
    t.status = 'wait'; t.readyAt ??= at; const r: GateRec = { attempt: t.attempt, version: t.version, submittedAt: at }; t.recs.push(r)
    const days = intBetween(this.u('route', t.id, t.attempt), this.cfg.routing[0], this.cfg.routing[1]); t.ev = this.ev('submit', `${GATE_NAMES[t.gate!]}: ${s.cases[t.caseId].name} submitted (version ${t.version}, attempt ${t.attempt}).`, [t.caseId, t.id], { actor: 'Project sub-lead', causes: [t.ev ?? 0], next: 'waiting', evidence: 'Submission packet' }); this.at(addWorkdays(this.cfg.cal, at, days), PRIO.gate, 'gateArrive', t.gate, t.id)
  }
  private reviewMin(g: GateId, id: string, a: number) { const c = this.cfg, u = this.u('rev', id, a); return Math.round(g === 'isrpdd' || g === 'isrpprod' ? triangular(u, ...c.isrpReview) : c.otherReview[0] + u * (c.otherReview[1] - c.otherReview[0])) }
  on_gateArrive(g: GateId, id: string) {
    const G = this.s.gates[g], t = this.s.tasks[id], m = this.reviewMin(g, id, t?.attempt ?? 1); if (t) t.recs.at(-1)!.arrivedAt = this.s.t
    if (g === 'business') { const r = t.recs.at(-1)!; r.reviewStart = this.s.t; r.reviewMin = m; this.at(addWork(this.cfg.cal, this.s.t, m), PRIO.gate, 'gateDecide', g, id); return }
    G.q.push({ task: id, at: this.s.t, min: m }); this.gateNext(g)
  }
  private gateNext(g: GateId) {
    const G = this.s.gates[g]; if (G.cur || !G.q.length) return; if (G.closedUntil && this.s.t < G.closedUntil) { this.at(G.closedUntil, PRIO.gate, 'gateWake', g); return }
    if (G.multUntil && this.s.t > G.multUntil) { G.mult = 1; G.multUntil = undefined }
    const x = G.q.shift()!, budget = Math.min(480, this.cfg.isrpBudget * G.mult), win = { ...this.cfg.cal, hours: budget / 60 }, start = clampWork(win, this.s.t), end = addWork(win, start, x.min); G.cur = { ...x, start, end }; G.waits.push(start - x.at)
    const t = this.s.tasks[x.task]; if (t) { const r = t.recs.at(-1)!; r.reviewStart = start; r.reviewMin = x.min } this.at(end, PRIO.gate, 'gateDecide', g, x.task)
  }
  on_gateWake(g: GateId) { this.gateNext(g) }
  on_gateDecide(g: GateId, id: string) {
    const s = this.s, G = s.gates[g], t = s.tasks[id]; if (g !== 'business') { G.reviewMin += G.cur!.min; G.served++; G.cur = null; this.gateNext(g) } if (!t || t.status !== 'wait') return
    const c = s.cases[t.caseId], r = t.recs.at(-1)!, P = s.policy, isrp = g === 'isrpdd' || g === 'isrpprod'; r.decidedAt = s.t
    let p = isrp ? this.cfg.isrpReturn * (g === 'isrpdd' && P.designPrep ? this.eff(.2) : 1) : t.step === 'uat' ? s0(this.cfg.pUat * (P.testAuto && s.testStart && s.t > s.testStart ? this.eff(.3) : 1) * (1 + P.ai * this.cfg.aiDefect) * this.improveF()) : this.cfg.otherReturn * (t.step === 'bizsign' && P.readiness ? this.eff(.4) : 1) * (P.evidenceEarly && (g === 'cab' || g === 'tcoe' || g === 'design') ? this.eff(.5) : 1)
    if (t.attempt > 1) p *= .5; let ret = this.u('ret', id, t.attempt) < p; const rep = this.u('cat', id, t.attempt) < this.cfg.repeatShare, F = FINDINGS.filter(f => f.repeat === rep), f = F[Math.floor(this.u('cat2', id, t.attempt) * F.length)]
    if (ret && isrp && rep && (P.precheck || c.checked) && this.u('prevent', id, t.attempt) < .7 * this.cfg.benefitScale) { ret = false; s.counters.avoided++ }
    if (!ret) { if (isrp && t.attempt === 1) s.counters.isrpFirst++; r.decision = 'approved'; t.ev = this.ev('gate', `${STEP[t.step].name}: approved for ${c.name}.`, [c.id, id], { actor: STEP[t.step].owner, causes: [t.ev ?? 0], prev: 'waiting', next: 'approved', evidence: STEP[t.step].evidence }); this.complete(t); return }
    r.decision = 'returned'; s.counters.returns++; r.category = t.step === 'uat' ? 'Defect found in UAT' : f.c; r.repeat = rep; r.comment = t.step === 'uat' ? 'Business testers found a defect.' : f.text; c.findings.push(r.category)
    t.ev = this.ev('gate', `${STEP[t.step].name}: ${c.name} returned. ${r.comment}`, [c.id, id], { actor: STEP[t.step].owner, causes: [t.ev ?? 0], prev: 'waiting', next: 'waiting on team', vis: t.step === 'uat' ? 'known' : 'hidden', evidence: 'Review comment' })
    if (t.step === 'uat') { s.counters.uatFail++; const v = t.version, R = ['unit', 'uatdep', 'uat'].map(x => s.tasks[`${c.id}:${x}:v${v}`]); this.correct(c, t, R, .05, 'UAT defect'); return }
    t.status = 'returned'; t.attempt++; const rid = `${id}:reply${t.attempt}`, m = isrp ? 240 + 240 * this.u('rw', id, t.attempt) : 60 + 120 * this.u('rw', id, t.attempt), rt: Task = { id: rid, caseId: c.id, step: 'reply', name: `Answer ${GATE_NAMES[g]} comment`, kind: 'work', cat: 'rework', skill: c.skill, role: 'dev', effort: m, remain: m, status: 'hidden', deps: [], attempt: 1, version: t.version, recs: [], next: id, boost: .6, spent: 0, workedAt: 0, ev: t.ev }
    s.tasks[rid] = rt; c.tasks.push(rid); const b: Blocker = { id: 'B-' + rid, taskId: rid, caseId: c.id, occurred: s.t, category: r.category, hidden: true }; s.blockers.push(b)
    let lag = Math.floor(this.u('lag', rid) * (this.cfg.notice ?? 5)) + (P.lean ? 1 : 0); if (P.owners) lag = Math.min(lag, 2); if (P.style === 'close') lag = Math.min(lag, 1); this.at(lag ? addWorkdays(this.cfg.cal, s.t, lag) : s.t + 60, PRIO.discover, 'discover', b.id, 'Owner checked the review portal')
  }
  private thuResubmit(t: Task) {
    const s = this.s, cal = this.cfg.cal, d = dayOf(s.t), ok = s.t % DAY <= 720; let dd = nextWorkday(cal, d); if (!ok) dd = nextWorkday(cal, dd); t.status = 'wait'; t.attempt++; t.recs.push({ attempt: t.attempt, version: 1, submittedAt: s.t, arrivedAt: s.t })
    t.ev = this.ev('submit', `Clarification sent at ${fmtShort(s.t)}, ${ok ? 'before' : 'after'} the 12:00 cutoff. Decision due ${fmtShort(dd * DAY + 600)}.`, ['THU', t.id], { actor: 'Project sub-lead', causes: [t.ev ?? 0], param: 'Daily cutoff 12:00; next-working-day decision 10:00' }); this.at(dd * DAY + 600, PRIO.gate, 'thuDecision')
  }
  on_thuDecision() { const t = this.s.tasks['THU:isrp'], r = t.recs.at(-1)!; r.reviewStart = this.s.t; r.decidedAt = this.s.t; r.decision = 'approved'; t.ev = this.ev('gate', 'ISRP granted the design clearance and the development clearance for the demo.', ['THU', t.id], { actor: 'ISRP reviewer', causes: [t.ev ?? 0], next: 'approved' }); this.complete(t) }
  private book(t: Task) {
    const s = this.s, c = s.cases[t.caseId]; for (const g of ['cab', 'tcoe', 'design']) if (s.tasks[`${c.id}:${g}:v${t.version}`]?.status !== 'done') throw new Error('Slot needs CAB, TCOE and Design for this version')
    let d = dayOf(s.t); for (; ; d++) { const w = d * DAY + 840; if ((dowOf(d) === 1 || dowOf(d) === 3) && isWork(this.cfg.cal, d) && w > s.t + 60 && this.room(w, c)) { (s.slots[w] ??= []).push(c.id); t.slotAt = w; break } }
    t.status = 'wait'; t.readyAt ??= s.t; t.ev = this.ev('slot', `Deployment slot confirmed for ${c.name}: ${fmtShort(t.slotAt!)}.`, [c.id, t.id], { actor: `Change coordinator ${s.slots[t.slotAt!].length}`, causes: [t.ev ?? 0] }); this.at(t.slotAt!, PRIO.gate, 'slotOpen', t.id)
  }
  /** Each window has a fixed number of slots. With bundling, up to three small changes share one. */
  private room(w: number, c: Case) {
    const L = this.s.slots[w] ?? [], cap = this.cfg.slots ?? 2, sm = (x: Case) => x.type === 'small' || x.type === 'patch'; if (!this.s.policy.bundle) return L.length < cap
    const all = [...L.map(i => this.s.cases[i]), c], n = all.filter(sm).length; return all.length - n + Math.ceil(n / 3) <= cap
  }
  on_slotOpen(id: string) {
    const t = this.s.tasks[id], c = this.s.cases[t.caseId], dep = this.s.tasks[`${c.id}:deploy:v${t.version}`]
    if (c.heldUntil! > this.s.t || !this.s.people.some(p => this.qualified(p, dep))) { this.s.counters.missedSlots++; this.ev('missed-slot', `Slot missed for ${c.name}: no qualified release owner available. Moving to the next window.`, [c.id], { causes: [t.ev ?? 0], actor: 'Release desk' }); this.book(t); return } this.complete(t)
  }

  // ---------- discovery
  private find(b: Blocker, how: string) {
    if (b.discoveredAt !== undefined) return; const s = this.s, t = s.tasks[b.taskId]; b.knownAt ??= s.t; b.discoveredAt = s.t; b.how = how; b.hidden = false; const g = s.tasks[t.next!]; const src = s.log.find(e => e.id === g?.ev); if (src && src.vis === 'hidden' && src.revealedAt === undefined) src.revealedAt = s.t
    t.ev = this.ev('discover', `Blocker found on ${s.cases[b.caseId].name}: ${b.category}. ${how}.`, [b.caseId, b.taskId], { actor: 'Project team', causes: [g?.ev ?? 0], hours: 0 }); if (t.status === 'hidden') { t.status = 'pending'; this.activate(t) }
  }
  private know(b: Blocker, how: string) { if (b.knownAt !== undefined) return; b.knownAt = this.s.t; b.how = how; const g = this.s.tasks[this.s.tasks[b.taskId].next!], src = this.s.log.find(e => e.id === g?.ev); if (src) src.revealedAt = this.s.t; this.ev('evidence', `You learned: ${this.s.cases[b.caseId].name} is waiting for our answer (${b.category}). Nobody has been assigned.`, [b.caseId], { actor: 'You', causes: [g?.ev ?? 0], evidence: how }) }
  on_discover(id: string, how: string) { const b = this.s.blockers.find(b => b.id === id)!; if (this.s.cases[b.caseId].status !== 'cancelled') this.find(b, how) }
  on_meeting(m: any, d: number) { for (const b of this.s.blockers) if (b.discoveredAt === undefined && b.caseId !== 'THU' && b.occurred < this.s.t && this.u('raise' + m.id, b.id, d) < (m.decision ? .85 : .3)) this.find(b, `Raised in ${m.name}`) }
  on_written(d: number) { for (const b of this.s.blockers) if (b.discoveredAt === undefined && b.caseId !== 'THU' && b.occurred < this.s.t && this.u('raisewritten', b.id, d) < .7) this.find(b, 'Written blocker update') }

  // ---------- staff changes
  private changeTeam(p: Person, to: Pid, why: string) { for (const k of [...p.assigned]) if (!this.s.tasks[k].pin) this.unassign(p, k); p.team = to; this.ev('move', `${p.name} moved to ${to[0].toUpperCase() + to.slice(1)}. ${why}.`, [p.id], { actor: 'Section Head' }) }
  private slow(p: Person, days: number, f: number) { if (!p.onboard || p.onboard.to < this.s.t || p.onboard.f > f) p.onboard = { from: this.s.t, to: addWorkdays(this.cfg.cal, this.s.t, days), f } }
  private setSubs(n: number) {
    const subs = () => this.s.people.filter(p => p.role === 'sub'); while (subs().length > n) { const p = subs().at(-1)!; for (const k of [...p.assigned]) this.unassign(p, k); p.role = 'dev' }
    while (subs().length < n) { const p = this.s.people.find(p => p.role === 'dev' && p.goTo && !p.skills.integration) ?? this.devs()[0]; for (const k of [...p.assigned]) this.unassign(p, k); p.role = 'sub' } this.cfg.subLeads = n
  }
  resolvePerson(x: string): string { const s = this.s; if (x === 'specialist') return 'd14'; if (x === 'reliable') return 'd21'; if (x === 'vendor') return 'd12'; return this.pm.has(x) ? x : s.people.at(-1)!.id }

  // ---------- decisions
  on_setup(a: Action) { this.on_act(a) }
  on_act(a: Action) {
    const s = this.s, cal = this.cfg.cal, c = 'caseId' in a && a.caseId ? s.cases[a.caseId] : undefined, you = { actor: 'You' }, sh = (m: number) => { s.shMin += m }
    if ('caseId' in a && a.caseId && !c) return
    const open = c ? s.blockers.filter(b => b.caseId === c.id && b.resolvedAt === undefined) : []
    switch (a.type) {
      case 'policy': {
        const o = s.policy, P = { ...o, ...structuredClone(a.patch) } as Policy; s.policy = P; s.policyLog.push({ t: s.t, label: a.label ?? Object.keys(a.patch).join(', ') })
        if (P.structure !== o.structure) { s.people.forEach(p => { p.train += 120; this.slow(p, 10, .92); if (p.role !== 'dev') p.debt += 360 }) }
        if (P.ai !== o.ai) { const old = new Set(this.aiIds); this.refreshAi(); this.aiIds.forEach(i => { if (!old.has(i)) this.person(i).train += 480 }); s.aiStart ??= s.t }
        if (P.testAuto && !o.testAuto) { this.devs().slice(0, 8).forEach(p => { p.train += 600 }); s.testStart = addWorkdays(cal, s.t, 15) }
        if (P.tool !== o.tool || P.toolAdoption !== o.toolAdoption) { this.devs().slice(0, Math.round(25 * P.toolAdoption)).forEach(p => { p.train += 240 }); this.person('lead').debt += 480; s.toolStart = addWorkdays(cal, s.t, 15) }
        if (P.precheck && !o.precheck) s.people.forEach(p => { if (p.role === 'sub') p.debt += 240 })
        if ((P.improve && !o.improve) || (P.coaching && !o.coaching)) s.improveSince = s.t
        this.refreshReserve(Math.floor(s.t / WEEK)); this.ev('policy', `Operating change: ${a.label ?? Object.keys(a.patch).join(', ')}.`, [], { ...you, param: JSON.stringify(a.patch) }); this.accept(); break
      }
      case 'leave': { const p = this.person(this.resolvePerson(a.person)); let d = dayOf(s.t); if (s.t % DAY >= cal.open || !isWork(cal, d)) d = nextWorkday(cal, d); const from = d; let n = a.days; while (n > 1) { d = nextWorkday(cal, d); n-- } p.leaves.push([from, d]); this.at(openAt(cal, from), PRIO.cal, 'leaveStart', p.id); this.ev('leave', `${p.name} is away for ${a.days} working days.`, [p.id]); break }
      case 'move': {
        let L = this.devs().filter(p => p.team === a.from && !this.isLeave(p)); if (a.person) L = L.filter(p => p.id === a.person); else L = L.filter(p => !(a.protect !== false && (p.skills.integration || p.skills.release || p.skills.gis))).sort((x, y) => (toSkill(y, a.to) - toSkill(x, a.to)) || (x.id < y.id ? -1 : 1))
        for (const p of L.slice(0, a.n)) { this.changeTeam(p, a.to, a.days ? `For ${a.days} working days` : 'Until changed'); p.train += 240; this.slow(p, 5, .85); const m = s.people.find(q => q.role === 'sub' && q.team === a.to); if (m) m.debt += 120; if (a.days) p.returnAt = addWorkdays(cal, s.t, a.days) } sh(30); break
      }
      case 'inject': {
        const x = a.spec, n = blankCase({ id: x.id, name: x.name, portfolio: x.portfolio, type: x.ctype, skill: x.skill ?? ({ wave: 'ai', bridge: 'power', horizon: 'sap', workshop: 'web' } as const)[x.portfolio], effortH: x.effortH, created: s.t, urgent: !!x.urgent, sponsor: x.sponsor ?? 'Business sponsor', influence: x.influence ?? .8, value: .7, parent: x.parent, channel: x.informal ? 'chat' : 'D2D', focal: !!a.focal })
        if (x.stage && x.stage !== 'register') n.created = clampWork(cal, s.t - 40 * DAY); n.registeredAt = x.informal ? addWorkdays(cal, s.t, 3) : n.created; if (x.informal) { n.unregMin = 90; this.at(n.registeredAt + 60, PRIO.arrive, 'dup', n.id) }
        this.addCase(n); this.mkTasks(n, pathFor(n.type), 1); if (a.focal) s.focal = n.id; const e = this.ev('trigger', `${n.name} arrived from ${n.sponsor}.`, [n.id], { actor: n.sponsor }); s.tasks[n.tasks[0]].ev = e
        n.due = closeAt(cal, dayOf(addWorkdays(cal, s.t, x.dueDays))); n.dueOriginal = n.due
        if (x.stage && x.stage !== 'register') this.fastForward(n, x.stage, n.created, s.t, .5); else { n.status = 'active'; n.acceptedAt = s.t; this.activate(s.tasks[n.tasks[0]]) } break
      }
      case 'scope': {
        if (!c) break; sh(30); if (a.mode === 'defer') { const id = c.id + '-L' + s.order.length; const n = blankCase({ id, name: c.name + ' later change', portfolio: c.portfolio, type: 'small', skill: c.skill, effortH: Math.min(a.hours, 40), created: s.t, parent: c.id, registeredAt: s.t, sponsor: c.sponsor }); this.addCase(n); this.mkTasks(n, pathFor('small'), 1); this.ev('scope', `Change deferred to the backlog as a linked enhancement of ${c.name}.`, [c.id, id], you); break }
        c.scopeNow += a.hours; if (a.mode === 'trade') { c.scopeRemoved += a.hours; this.ev('scope', `Scope traded on ${c.name}: ${a.hours} h added, ${a.hours} h removed.`, [c.id], you) }
        if (a.mode === 'change') { this.moveDue(c, Math.max(3, Math.ceil(a.hours / 8) + 3), 'Approved change request'); this.trust('sponsor', -1, 'Change request took a formal step') }
        const u = c.tasks.map(i => s.tasks[i]).filter(t => t.version === c.version), rs = ['unit', 'uatdep', 'uat', 'isrpprod', 'cab', 'tcoe', 'design'].map(x => u.find(t => t.step === x)!).filter(Boolean), reopened = rs.filter(t => t.status === 'done' || t.status === 'ready' || t.status === 'wait')
        if (a.mode !== 'trade' || reopened.length) { const id = `${c.id}:chg${s.evN}`, m = a.hours * 60 * (a.mode === 'trade' ? .3 : 1), t: Task = { id, caseId: c.id, step: 'change', name: 'Build agreed scope change', kind: 'work', cat: 'direct', skill: c.skill, role: 'dev', effort: m, remain: m, status: 'pending', deps: [], attempt: 1, version: c.version, recs: [], boost: .5, spent: 0, workedAt: 0 }; s.tasks[id] = t; c.tasks.push(id); if (reopened.length && rs[0].status !== 'pending') { for (const r of reopened) { if (r.assignee) this.unassign(this.person(r.assignee), r.id); this.ready.delete(r.id); r.status = 'pending'; r.remain = r.effort * .6; r.attempt++; r.assignee = undefined } t.next = rs[0].id } else rs[0]?.deps.push(id); this.activate(t); this.ev('scope', `Scope change of ${a.hours} h on ${c.name} (${a.mode === 'change' ? 'formal change' : a.mode === 'trade' ? 'traded' : 'absorbed, date unchanged'}). ${reopened.length ? 'Affected testing and approvals reopen.' : ''}`, [c.id], you) } break
      }
      case 'priority': if (c) { c.boost += a.boost; sh(15); this.ev('priority', `${c.name} moved ${a.boost > 0 ? 'up' : 'down'} the order of work. No capacity was created.`, [c.id], you) } break
      case 'renegotiate': if (c) { sh(30); const w = c.focal ? 'sponsor' : 'sponsor'; if (s.trust[w].v < 30) { this.ev('request', `The sponsor for ${c.name} asked for the Senior Manager to join before moving the date. Date unchanged.`, [c.id], you); break } this.moveDue(c, a.days, 'Renegotiated with sponsor'); this.trust(w, c.missed ? -3 : -1, c.missed ? 'Date moved after it was missed' : 'Date moved with notice'); if (c.due! > s.t) c.missed = false } break
      case 'hold': { sh(20); const L = c ? [c] : s.order.map(i => s.cases[i]).filter(x => x.portfolio === a.portfolio && x.status !== 'closed' && x.status !== 'verified' && !x.focal && x.type !== 'support'); const until = addWorkdays(cal, s.t, a.days); for (const x of L) { x.heldUntil = until; for (const k of x.tasks) { const t = s.tasks[k]; if (t.assignee && t.status === 'ready') { this.unassign(this.person(t.assignee), k); t.remain *= a.keepContext ? 1.01 : 1.08 } } } this.at(until, PRIO.arrive, 'wake'); this.ev('hold', `${c ? c.name : 'All ' + a.portfolio + ' work'} paused for ${a.days} working days. Restart cost ${a.keepContext ? '1% with notes kept' : '8% of unfinished work'}.`, L.map(x => x.id), you); break }
      case 'xtrain': {
        sh(15); const exp = s.people.filter(p => (p.skills[a.skill] ?? 0) >= .9).sort((x, y) => y.skills[a.skill]! - x.skills[a.skill]!)[0], bk = this.devs().filter(p => p !== exp && (p.skills[a.skill] ?? 0) < .9).sort((x, y) => (y.team === exp.team ? 1 : 0) - (x.team === exp.team ? 1 : 0) || (y.skills[a.skill] ?? 0) - (x.skills[a.skill] ?? 0))[0]; if (!exp || !bk) break
        const [ex, tr, lv, days] = a.mode === 'none' ? [0, 0, .45, 0] : a.mode === 'doc' ? [240, 120, .6, 3] : [480, 960, .85, 10]; exp.train += ex; bk.train += tr; this.at(addWorkdays(cal, s.t, days), PRIO.arrive, 'trained', { p: bk.id, skill: a.skill, lv, tested: a.mode === 'rehearsed' })
        this.ev('training', `${bk.name} named as backup for ${a.skill}: ${a.mode === 'none' ? 'on paper only' : a.mode === 'doc' ? 'documented handover' : 'rehearsed with a supervised task and independent check'}.`, [exp.id, bk.id], { ...you, hours: (ex + tr) / 60 }); break
      }
      case 'replace': { const p = this.person(this.resolvePerson(a.person)); sh(60); this.ev('replace', `Replacement requested for one outsourced seat (${p.name}). Vendor response takes 10 working days. Headcount stays 30.`, [p.id], you); this.at(addWorkdays(cal, s.t, 10), PRIO.arrive, 'replaced', p.id); break }
      case 'onboard': { const p = this.person(this.resolvePerson(a.person)); this.slow(p, a.days, a.f); p.train += 480; break }
      case 'unblock': { const p = this.person(this.resolvePerson(a.person)); p.train += a.hours * 60; const m = s.people.find(q => q.role === 'sub' && q.team === p.team); if (m) m.debt += a.hours * 30; if (p.onboard) p.onboard.to = Math.min(p.onboard.to, addWorkdays(cal, s.t, 8)); this.ev('coaching', `${p.name} received access, clear expectations and ${a.hours} h of guided support.`, [p.id], you); break }
      case 'gate': for (const g of a.gate === 'isrp' ? (['isrpdd', 'isrpprod'] as GateId[]) : [a.gate]) { const G = s.gates[g], u = addWorkdays(cal, s.t, a.days); if (a.closed) G.closedUntil = u; if (a.mult) { G.mult = a.mult; G.multUntil = u } this.ev('external', `${GATE_NAMES[g]}: ${a.closed ? `reviewer unavailable for ${a.days} working days` : `review time ×${a.mult} for ${a.days} working days`}.`, [], { actor: GATE_NAMES[g] }) } break
      case 'incident': { const id = this.cfg.focal === 'INC' && !s.cases.INC ? 'INC' : 'INC' + (s.order.length + 1), par = c ?? s.cases.UC05, n = blankCase({ id, name: `Patch for ${par.name}`, portfolio: par.portfolio, type: 'patch', skill: par.skill, effortH: a.hours, created: s.t, registeredAt: s.t, urgent: true, parent: par.id, focal: this.cfg.focal === 'INC' }); this.addCase(n); this.mkTasks(n, pathFor('patch'), 1); if (n.focal) s.focal = id; this.ev('incident', `Production issue on ${par.name}. A patch is prepared, then re-enters at unit testing and repeats every downstream gate.`, [id, par.id], { actor: 'Operations' }); this.start(n); n.due = closeAt(cal, dayOf(addWorkdays(cal, s.t, 18))); n.dueOriginal = n.due; break }
      case 'hours': s.hoursOverride = { until: addWorkdays(cal, s.t, a.days), hours: a.hours }; this.ev('calendar', `Reduced working hours: ${a.hours} h a day for ${a.days} working days.`, []); break
      case 'inquire': if (c) { sh(a.via === 'walkthrough' ? 30 : 15); const b = open.filter(b => b.knownAt === undefined); this.ev('inquiry', `You checked ${c.name}: ${a.via}.${b.length ? '' : ' Nothing new was found.'}`, [c.id], you); b.forEach(b => this.know(b, a.via)) } break
      case 'assign': if (c) { sh(10); const o = a.owner ?? 'Project sub-lead'; const e = this.ev('ownership', `${o} now owns the next step on ${c.name}${a.checkpoint ? ', with a checkpoint today' : ''}.`, [c.id], you); open.forEach(b => { b.owner = o; const t = s.tasks[b.taskId]; this.find(b, `Assigned by you to ${o}`); t.boost += 1; if (!this.lite && t.ev) s.log.find(x => x.id === t.ev)?.causes.push(e) }); if (a.checkpoint) s.checkpoints.push({ t: s.t + 120, caseId: c.id, owner: o }); if (!open.length) c.boost += .1 } break
      case 'status': if (c) { sh(15); const p = this.progress(c); this.ev('status', `Status reply on ${c.name}: ${p.done} of ${p.total} tasks done (${Math.round((p.done / p.total) * 100)}% by count). The reply did not say what the next task is waiting for.`, [c.id], { actor: 'Main technical lead' }) } break
      case 'warn': if (c) { sh(15); if (c.warned === undefined) { c.warned = s.t; this.trust(a.to, 2, `Early warning on ${c.name}`) } this.ev('warning', `Early risk warning sent on ${c.name}.`, [c.id], you) } break
      case 'escalate': if (c) { sh(20); this.ev('escalation', `Counterpart contacted about ${c.name}. The issue is now visible; the review steps did not get shorter.`, [c.id], you); open.forEach(b => this.know(b, 'Counterpart reply')); this.trust('senior', -1, `An escalation was needed on ${c.name}`) } break
      case 'addDev': if (c) { sh(15); const p = this.devs().filter(p => p.team === c.portfolio && !p.assigned.some(k => s.tasks[k].pin)).at(-1); if (p) { p.train += 120; if (p.cur) this.stop(p); this.ev('move', `${p.name} joined ${c.name} (2 h to learn the context). The pending decision is not theirs to make, and the remaining demo work is sequential.`, [c.id, p.id], you) } } break
      case 'promise': if (c) { s.promises.push({ t: s.t, caseId: c.id, to: a.to, due: c.due ?? s.t, verified: a.verified, state: 'open' }); this.ev('promise', `You promised ${c.name} by ${fmtShort(c.due ?? s.t)}${a.verified ? '' : ' before checking the evidence'}. A promise is not an approval.`, [c.id], you) } break
      case 'talk': sh(10); this.trust(a.to, a.delta, a.why); this.ev('talk', a.text, a.caseId ? [a.caseId] : [], you); break
      case 'request': sh(20); this.ev('request', `Decision requested from ${a.to}: ${a.what}. Nothing changes until it is approved.`, [], you); break
      case 'org': { const before = s.people.length; this.setSubs(a.subs); s.people.forEach(p => { if (p.role !== 'dev') p.debt += 240 }); this.refreshReserve(); this.refreshAi(); this.ev('org', `${a.subs} sub-leads now lead ${a.subs} teams. Seats stay at ${before}. Hands-on developers: ${this.devs().length}.`, [], you); break }
      case 'extra': if (c) { c.extraPool += a.hours * 60; this.ev('extra', `You asked for up to ${a.hours} voluntary extra hours on ${c.name}. People may decline.`, [c.id], you) } break
      case 'load': for (const p of s.people) if (a.who === 'all' || p.role !== 'dev') p.debt += a.minutes; break
      case 'note': this.ev('note', a.text, [], you)
    }
    this.reqAlloc()
  }
  private moveDue(c: Case, days: number, why: string) { if (c.due === undefined) return; const to = c.due + 0, n = c.type === 'demo' ? addWorkdays(this.cfg.cal, to, days) : closeAt(this.cfg.cal, dayOf(addWorkdays(this.cfg.cal, to - 1, days))); c.dueHistory.push({ t: this.s.t, from: to, to: n, why }); c.due = n; this.ev('date', `${c.name}: date moved from ${fmtShort(to)} to ${fmtShort(n)} (${why}). The original date stays on record.`, [c.id], { actor: 'You' }) }
  on_wake() { this.accept(); this.reqAlloc() }
  on_leaveStart(id: string) { const p = this.person(id), P = this.s.policy; if (!this.isLeave(p)) return; const long = p.leaves.some(l => l[1] - l[0] >= 3); if (long) for (const k of [...p.assigned]) { const t = this.s.tasks[k]; if (t.pin) continue; if (!this.s.people.some(q => q !== p && this.qualified(q, t))) continue; this.unassign(p, k); if (t.startAt !== undefined) t.remain += P.leaveHandover ? 30 : Math.min(240, t.effort * .1) } if (long && P.leaveHandover) { const m = this.s.people.find(q => q.role === 'sub' && q.team === p.team); if (m) m.debt += 60 } }
  on_trained(x: { p: string; skill: Skill; lv: number; tested: boolean }) { const p = this.person(x.p); p.skills[x.skill] = Math.max(p.skills[x.skill] ?? 0, x.lv); if (x.tested && !p.tested.includes(x.skill)) p.tested.push(x.skill); this.ev('training', `${p.name} can now cover ${x.skill}${x.tested ? ' (tested by a supervised task)' : ' (not tested)'}.`, [p.id]); this.reqAlloc() }
  on_replaced(id: string) { const p = this.person(id); for (const k of [...p.assigned]) { const t = this.s.tasks[k]; this.unassign(p, k); if (t.startAt !== undefined) t.remain += Math.min(480, t.effort * .15) } p.name = 'New joiner ' + p.id.slice(1); p.onboard = { from: this.s.t, to: addWorkdays(this.cfg.cal, this.s.t, 30), f: .5 }; p.train += 960; const m = this.s.people.find(q => q.role === 'sub' && q.team === p.team); if (m) m.mentorUntil = addWorkdays(this.cfg.cal, this.s.t, 15); this.ev('replace', 'Replacement arrived in the same seat. Half speed at first, with mentoring time from the sub-lead.', [p.id]); this.reqAlloc() }
}
const s0 = (p: number) => clamp(p, 0, .95)
const toSkill = (p: Person, to: Pid) => ({ wave: p.skills.ai ?? 0, bridge: Math.max(p.skills.power ?? 0, p.skills.sap ?? 0), horizon: Math.max(p.skills.sap ?? 0, p.skills.web ?? 0), workshop: p.skills.web ?? 0 })[to]
export const isReady = (c: Case) => c.type === 'demo' ? c.demoReadyAt !== undefined : c.verifiedAt !== undefined
export function stepProgress(s: State, c: Case) {
  const path = pathFor(c.type); let done = 0
  for (const p of path) { const T = c.tasks.map(i => s.tasks[i]).filter(t => t.step === p && t.status !== 'cancelled'), v = Math.max(...T.map(t => t.version)), L = T.filter(t => t.version === v); if (L.length && L.every(t => t.status === 'done')) done++ }
  return { done, total: path.length }
}
