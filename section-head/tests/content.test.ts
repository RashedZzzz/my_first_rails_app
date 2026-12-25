import { describe, expect, test } from 'vitest'
import { Sim } from '../src/engine/engine'
import { baseConfig, thursdayConfig } from '../src/engine/config'
import { DAY, dowOf, dayOf, START } from '../src/engine/calendar'
import { parse, EXAMPLES, type Change } from '../src/nlp/parser'
import { buildConfig, judge, SCENARIOS, validateScenario } from '../src/content/scenarios'
import { INTERVENTIONS } from '../src/content/interventions'
import { PRACTICES } from '../src/content/practices'
import { ASSUMPTIONS, getPath } from '../src/content/assumptions'
import { INTENTS, PEOPLE, reply } from '../src/content/stakeholders'
import { flags, visibleLog, maskedStatus } from '../src/engine/view'
import { warnings } from '../src/coach/coach'
import { metrics } from '../src/engine/metrics'
const sim = () => new Sim(baseConfig(), 3), ok = (s: string) => { const r = parse(s, sim()); expect(r.status).toBe('change'); return r as Change }
describe('Plain-English commands', () => {
  test('reserve 20% from next Monday, reclaimable', () => { const r = ok(EXAMPLES[0]); expect(r.actions[0]).toMatchObject({ type: 'policy', patch: { reserve: .2, reserveMode: 'reclaim' } }); expect(dowOf(dayOf(r.when))).toBe(0); expect(r.when).toBe(START + 7 * DAY) })
  test('move two developers for three weeks and warn about missing backup', () => { const r = ok(EXAMPLES[1]); expect(r.actions[0]).toMatchObject({ type: 'move', from: 'horizon', to: 'bridge', n: 2, days: 15, protect: true }); expect(r.conflicts.length).toBe(1) })
  test('Sunday review asks for Monday or an exception', () => { const r = parse(EXAMPLES[2], sim()); expect(r.status).toBe('ask'); if (r.status !== 'ask') return; expect(r.choices.length).toBe(2); const x = r.choices[0].result as Change; expect((x.actions[0] as any).patch.meetings.at(-1)).toMatchObject({ minutes: 25, who: 'leads', dow: 0 }); const s = sim(); s.decide((r.choices[1].result as Change).actions[0]); s.runTo(START + 7 * DAY); expect(metrics(s).extraH).toBeGreaterThanOrEqual(25 * 5 / 60) })
  test('remove status meeting, keep report, add written updates', () => { const r = ok(EXAMPLES[3]); const p = (r.actions[0] as any).patch; expect(p.meetings).toEqual([]); expect(p.written).toBe(true); expect(r.stays.join()).toContain('Excel') })
  test('ISRP turnaround asks which step, then diagnoses only', () => { expect(parse(EXAMPLES[4], sim()).status).toBe('ask'); expect(parse('Improve ISRP production turnaround', sim()).status).toBe('diagnose') })
  test('five squads keep 30 seats and show the hands-on change', () => { const r = ok(EXAMPLES[5]); expect(r.affects.join()).toContain('25 → 24'); const s = sim(); r.actions.forEach(a => s.decide(a)); expect(s.s.people.length).toBe(30) })
  test('attempts to skip a gate are refused', () => { for (const c of ['Skip ISRP production clearance', 'Deploy without CAB approval', 'Remove UAT to save time', 'bypass the TCOE gate', 'Deploy before design clearance', 'remove the weekly report', 'skip handover']) expect(parse(c, sim()).status, c).toBe('blocked') })
  test('headcount and purchases are refused', () => { for (const c of ['hire three developers', 'Buy a new tool']) expect(parse(c, sim()).status).toBe('blocked') })
  test('unsupported text changes nothing', () => { const s = sim(), h = JSON.stringify(s.s); expect(parse('make everything great', s).status).toBe('unknown'); expect(JSON.stringify(s.s)).toBe(h) })
  test('other examples are understood', () => { for (const e of EXAMPLES.slice(6)) expect(parse(e, sim()).status, e).toBe('change') })
})
describe('Scenario library', () => {
  test('20 numbered episodes and 12 templates, all valid', () => { expect(SCENARIOS.length).toBe(32); for (const s of SCENARIOS) expect(validateScenario(s), s.id).toEqual([]) })
  test('good judgement and good luck are separate', () => { const s = SCENARIOS[0], v = s.options.find(o => o.id === 'verify')!, st = s.options[0]; expect(judge(s, v, ['history'], 'poor').judgement).toBe('sound'); expect(judge(s, st, [], 'good').judgement).toBe('risky') })
  test('two approvals never get a slot', () => { const s = SCENARIOS.find(x => x.id === 'slot')!, x = new Sim(buildConfig(s), 11); s.options.find(o => o.id === 'two')!.actions.forEach(a => x.decide(a)); x.runTo(START + 45 * DAY); const t = x.s.tasks['FOC:slot:v1']; for (const g of ['cab', 'tcoe', 'design']) expect(x.s.tasks[`FOC:${g}:v1`].doneAt!).toBeLessThanOrEqual(t.slotAt!) })
})
describe('Hidden knowledge', () => {
  test('nothing leaks before the player asks', () => { const s = new Sim(thursdayConfig(), 1), leak = /data-access|data access|clarification/i; expect(visibleLog(s, false).map(e => e.text).join()).not.toMatch(leak); expect(flags(s, false).map(f => f.title + f.why).join()).not.toMatch(leak); expect(warnings(s, false).map(w => w.evidence).join()).not.toMatch(leak); expect(maskedStatus(s, s.s.tasks['THU:isrp'], false).label).toBe('Submitted (last report)'); expect(reply(s, PEOPLE.find(p => p.id === 'senior')!, 'status', s.s.cases.THU).text).not.toMatch(leak); s.decide({ type: 'inquire', caseId: 'THU', via: 'review history' }); expect(flags(s, false)[0].level).toBe('risk'); expect(visibleLog(s, false).map(e => e.text).join()).toMatch(leak) })
  test('evidence reveals but does not assign', () => { const s = new Sim(thursdayConfig(), 1); s.decide({ type: 'inquire', caseId: 'THU', via: 'x' }); expect(s.s.tasks['THU:clar'].status).toBe('hidden') })
  test('every stakeholder answers every intent', () => { const s = sim(); for (const p of PEOPLE) for (const i of INTENTS) expect(reply(s, p, i.id, s.s.cases.UC01).text.length).toBeGreaterThan(5) })
})
describe('Libraries', () => {
  test('every control changes the engine and reports a cost', () => { const base = JSON.stringify(sim().runTo(START + 30 * DAY).s.log.map(e => [e.t, e.text])); expect(new Set(INTERVENTIONS.map(i => i.id)).size).toBe(INTERVENTIONS.length); for (const i of INTERVENTIONS) { const s = sim(); i.actions.forEach(a => s.decide(a)); s.runTo(START + 30 * DAY); if (!['org-project', 'planned'].includes(i.id)) expect(JSON.stringify(s.s.log.map(e => [e.t, e.text])), i.id).not.toBe(base); expect(i.cost).toBeTruthy() } })
  test('practice cards link to real experiments and unread sources are marked', () => { for (const p of PRACTICES) { if (p.simulate) expect(INTERVENTIONS.some(i => i.id === p.simulate), p.id).toBe(true); if (p.url) expect(p.read === 'read' ? p.verified : p.context.startsWith('Not checked')).toBeTruthy() } })
  test('unknowns carry no number; editable ones point to a real setting', () => { for (const a of ASSUMPTIONS) { if (a.source === 'Unknown') expect(a.path ?? a.text).toBeUndefined(); if (a.path) expect(typeof getPath(baseConfig(), a.path), a.id).toBe('number') } })
})
