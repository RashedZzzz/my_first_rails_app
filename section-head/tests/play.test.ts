import { describe, expect, test } from 'vitest'
import { Sim } from '../src/engine/engine'
import { baseConfig } from '../src/engine/config'
import { DAY, START } from '../src/engine/calendar'
import { runPair, summarise, type Row, type RunSpec } from '../src/engine/compare'
import { metrics } from '../src/engine/metrics'
import { visibleBlockers } from '../src/engine/view'
import { SCENARIOS } from '../src/content/scenarios'
import { calibration, drillSpec, explain, question, recommend, RUNS, slot, THEMES, three, truthOf, type Call } from '../src/coach/calls'
import { build, DIALS, move, PRESETS, rankDials, rankSpec, readWorld, rulesOf, sayRank, sayWorld, SHOCKS, variant } from '../src/coach/dials'
import { askActions, headline, health, nextTurn, nums, quarterReview, WEEK, WEEKS, weekOf, weekReport, type Played } from '../src/coach/turns'
const all = (sp: RunSpec): Row[][] => Array.from({ length: sp.n }, (_, i) => runPair(sp, i))
function quarter(seed: number, pick: (w: number) => number) {
  const s = new Sim(baseConfig(), seed), P: Played[] = [], turns: ReturnType<typeof nextTurn>[] = []
  for (let w = 1; w <= WEEKS; w++) { const t = nextTurn(s, P), before = nums(s), t0 = s.s.t; turns.push(t); if (t.setup) { s.s.focal = undefined; t.setup.forEach(a => s.decide(a)) } const c = t.choices[pick(w)]; c.actions.forEach(a => s.decide(a)); s.runTo(START + w * WEEK); P.push({ week: w, t: t0, end: s.s.t, id: t.id, title: t.title, choice: c.label, tags: c.tags, caseId: t.caseId, lines: weekReport(s, t0, t.caseId), before, after: nums(s) }) }
  return { s, P, turns }
}
describe('Weekly play', () => {
  test('a quarter gives twelve different decisions, each with three choices and a cost', () => {
    for (const seed of [3, 7, 12]) { const { s, P, turns } = quarter(seed, w => w % 3); expect(turns).toHaveLength(12); expect(weekOf(s)).toBe(13); expect(new Set(turns.map(t => t.id)).size).toBeGreaterThanOrEqual(11); for (const t of turns) { expect(t.choices).toHaveLength(3); expect(new Set(t.choices.map(c => c.label)).size).toBe(3); t.choices.forEach(c => { expect(c.cost.length).toBeGreaterThan(3); expect(c.line + c.label + t.brief + t.title).not.toMatch(/undefined|NaN|FOC/) }) } expect(turns.filter(t => t.from)).toHaveLength(2); P.forEach(p => { expect(p.lines.length).toBeGreaterThan(0); expect(p.lines.length).toBeLessThanOrEqual(4); expect(p.lines.map(l => l.text).join()).not.toMatch(/undefined|NaN/) }) }
  })
  test('the same choices replay to the same quarter, and headcount and approvals never change', () => {
    const a = quarter(7, () => 0), b = quarter(7, () => 0); expect(JSON.stringify(a.s.s)).toBe(JSON.stringify(b.s.s)); expect(a.s.s.people).toHaveLength(30); const r = new Sim(a.s.cfg, 7, a.s.decisions).runTo(a.s.s.t); expect(metrics(r)).toEqual(metrics(a.s))
  })
  test('the review compares with the same quarter and no decisions, and keeps the same surprises', () => {
    const { s, P } = quarter(7, () => 2), R = quarterReview(s, P), idle = quarterReview(new Sim(s.cfg, 7).runTo(s.s.t), []); expect(R.none.arrivals).toBe(R.mine.arrivals); expect(R.text.length).toBeGreaterThan(20); expect(idle.text).toBe('Your decisions did not change the totals this time.')
  })
  test('team status shows only what was reported; asking the lead brings out a hidden return', () => {
    let found = 0; for (let seed = 1; seed < 40 && !found; seed++) { const s = new Sim(baseConfig(), seed); for (let d = 7; d < 60 && !found; d += 7) { s.runTo(START + d * DAY); for (const h of health(s)) { const ids = askActions(s, h.pid).map(a => (a as { caseId: string }).caseId), hid = s.s.blockers.filter(b => b.knownAt === undefined && b.resolvedAt === undefined && ids.includes(b.caseId)); if (!hid.length) continue; expect(h.items.some(i => i.kind === 'answer' && i.caseId === hid[0].caseId)).toBe(false); const c = new Sim(s.cfg, seed).runTo(s.s.t); askActions(c, h.pid).forEach(a => c.decide(a)); expect(visibleBlockers(c, false).some(b => b.id === hid[0].id)).toBe(true); found++; break } } } expect(found).toBe(1)
  })
  test('the headline matches the team signs', () => { const s = new Sim(baseConfig(), 7); expect(headline(health(s))).toBe('No problems reported.'); s.runTo(START + 28 * DAY); const n = health(s).filter(h => h.level === 'help').length; expect(headline(health(s))).toContain(['No', 'needs you', 'Two', 'Three', 'Four'][n]) })
  test('a safety margin moves only new promises, never the work', () => {
    const run = (m: number) => new Sim(baseConfig(), 5, m ? [{ t: START, a: { type: 'policy', patch: { margin: m } } }] : []).runTo(START + 20 * DAY), a = run(0), b = run(.5), id = a.s.order.find(i => a.s.cases[i].created > START && a.s.cases[i].due && a.s.cases[i].type !== 'support')!; expect(b.s.cases[id].due!).toBeGreaterThan(a.s.cases[id].due!); expect(b.estimateDays(b.s.cases[id])).toBe(a.estimateDays(a.s.cases[id])); expect(new Sim(baseConfig(), 5, [{ t: START, a: { type: 'policy', patch: { margin: 0 } } }]).runTo(START + 20 * DAY).s.cases[id].due).toBe(a.s.cases[id].due)
  })
})
describe('Control room', () => {
  const cfg = baseConfig(), w = readWorld(cfg)
  test('untouched dials change nothing, and each dial reaches the engine', () => {
    expect(build(cfg, {}, w)).toEqual({ cfg, rules: {} }); const x = build(cfg, {}, { demand: 6, big: .4, isrpTime: 2, isrpBack: .35, wip: 2, reserve: .2, margin: .5, ai: .5, structure: 'squads' }); expect(x.cfg.demand).toEqual([4, 8]); expect(x.cfg.mix.reduce((a, b) => a + b)).toBeCloseTo(1); expect(x.cfg.isrpBudget).toBe(120); expect(x.cfg.isrpReturn).toBe(.35); expect(x.rules).toEqual({ wip: 2, reserve: .2, margin: .5, ai: .5, structure: 'squads' }); expect(readWorld(x.cfg, x.rules)).toEqual({ demand: 6, big: .4, isrpTime: 2, isrpBack: .35, wip: 2, reserve: .2, margin: .5, ai: .5, structure: 'squads' })
  })
  test('the player’s own numbers and rules are kept underneath the dials', () => { const mine = { ...cfg, pUat: .4, demand: [2, 9] as [number, number] }, x = build(mine, { precheck: true }, { ...readWorld(mine, { precheck: true }), wip: 1 }); expect(x.cfg).toEqual(mine); expect(x.rules).toEqual({ precheck: true, wip: 1 }); const s = new Sim(cfg, 1); s.decide({ type: 'policy', patch: { precheck: true, margin: .3 } }); expect(rulesOf(s.s.policy)).toEqual({ precheck: true, margin: .3 }) })
  test('the same world reads as no change; slower ISRP reads as worse', () => {
    const go = (v: typeof w) => summarise(all({ cfg, seed: 100, days: 84, n: 10, variants: [variant('a', cfg, {}, w), variant('b', cfg, {}, v)] })), a = go({ ...w }); expect(sayWorld(a).tone).toBe('same'); expect(move(a, 1, 'attain')).toBe('same'); const b = go({ ...w, ...PRESETS[1].w }); expect(move(b, 1, 'attain')).toBe('worse'); expect(sayWorld(b).text).toMatch(/^You would probably meet fewer dates \(\d+%, was \d+%\), deliver less .* and keep requests open longer/)
  })
  test('ranking finds the true limit and separates what the player controls', () => { const sp = rankSpec(cfg, {}, w, 100, 84, 8); expect(sp.variants).toHaveLength(DIALS.length * 2); const R = rankDials(all(sp), 'attain'); expect(R).toHaveLength(DIALS.length); expect(R[0].d.id).toBe('isrpTime'); expect(R.find(r => r.yours && r.clear)!.d.id).toBe('margin'); expect(sayRank(R, 'attain')).toBe('ISRP review time moves dates met most. Of the things you control, it is safety margin on dates.') })
  test('each surprise is one event in week three and never removes an approval', () => { for (const x of SHOCKS) { const v = variant('s', cfg, {}, w, x.id), s = new Sim(cfg, 9, v.decisions).runTo(START + 40 * DAY); expect(v.decisions.every(d => d.t === START + 14 * DAY)).toBe(true); expect(s.s.people).toHaveLength(30); expect(Object.keys(s.s.gates)).toHaveLength(8) } })
})
describe('Exercises', () => {
  const by = (id: string) => SCENARIOS.find(s => s.id === id)!, truth = (id: string, o: string) => { const s = by(id), k = question(s, s.options.find(x => x.id === o)!), sp = drillSpec(s); sp.variants = [sp.variants[0], sp.variants[slot(s, k.test)]]; const rows = all({ ...sp, n: 8 }).map(r => { const out = Array(s.options.length).fill(r[0]); out[slot(s, k.test)] = r[1]; return out }); return [truthOf(s, k, rows), explain(s, k, rows)] as const }
  test('every scenario has a home, three short choices and one clear question', () => { const ids = THEMES.flatMap(t => t.ids); expect(ids.length).toBe(32); expect(new Set(ids)).toEqual(new Set(SCENARIOS.map(s => s.id))); for (const s of SCENARIOS) { expect(three(s)).toHaveLength(Math.min(3, s.options.length)); for (const o of s.options) { const k = question(s, o); expect(k.a).toHaveLength(3); expect(k.q).toMatch(/\?$/); expect(k.waited).toBe(o.id === 'wait'); expect(k.test.id).not.toBe('wait') } } })
  test('Thursday: checking the next step finishes sooner; a status update changes nothing', () => { expect(truth('thursday', 'verify')[0]).toBe('better'); expect(truth('thursday', 'status')[0]).toBe('same'); expect(truth('thursday', 'verify')[1]).toContain('The date was met in 8 of 8 versions, and in 0 of 8 with no change.') })
  test('Absence: trusting the paper backup finishes later', () => { expect(truth('absence', 'paper')[0]).toBe('worse') })
  test('calibration counts calls by how sure the player was, and never grades the person', () => {
    const c = (sure: 0 | 1 | 2, ok: boolean | null): Call => ({ sid: 'vp', title: '', choice: '', guess: 'better', sure, truth: ok === null ? null : ok ? 'better' : 'same', when: 0 }); expect(calibration([]).text).toContain('first call'); const r = calibration([c(2, true), c(2, true), c(2, false), c(2, false), c(1, true), c(0, null)]); expect([r.right, r.n]).toEqual([3, 5]); expect(r.by).toEqual([{ sure: 2, n: 4, right: 2 }, { sure: 1, n: 1, right: 1 }, { sure: 0, n: 0, right: 0 }]); expect(r.text).toContain('right 2 times in 4'); expect(calibration(Array(6).fill(c(2, true))).text).toContain('matches')
  })
  test('the next exercise is new, and practises the habit missed most', () => { expect(recommend([], {}).id).toBe('thursday'); const done = [{ sid: 'thursday' } as Call]; expect(recommend(done, {}).id).toBe('vp'); expect(recommend(done, { dignity: { met: 0, miss: 2 } }).rubric).toContain('dignity') })
  test('there are twenty versions of each exercise', () => { expect(drillSpec(by('vp')).n).toBe(RUNS); expect(drillSpec(by('reserve')).variants[0].decisions).toEqual([]) })
})
