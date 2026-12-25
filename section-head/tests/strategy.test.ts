import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import raw from '../src/content/outcomes.json'
import { ASKS, MOVES, move, movesFor, problem, PROBLEMS } from '../src/content/problems'
import { against, cells, effect, fresh, habits, make, pattern, pickCause, quarters, read, sentence, show, SEEN, tripped, worldOf, YEAR, yearDecisions, YearRun, YRUNS, YSEED, type Num, type Outcomes, type Play } from '../src/coach/strategy'
import { runOne } from '../src/engine/compare'
import { baseConfig, validateConfig } from '../src/engine/config'
import { DAY, START } from '../src/engine/calendar'
import { Sim } from '../src/engine/engine'
import { median, metrics } from '../src/engine/metrics'
import { ENGINE_VERSION } from '../src/engine/types'
const O = raw as unknown as Outcomes, ALL = PROBLEMS.flatMap(P => P.causes.map(c => ({ P, c }))), fx = (cid: string, k: any, m: string) => effect(k, O.causes[cid].v.none[k as 'attain']![0], O.causes[cid].v[m][k as 'attain']!, O.n), good = (e: string) => e === 'much' || e === 'some'
describe('Strategy: the cases', () => {
  test('five problems, three reasons each, every plan and tempting move is on the list', () => {
    expect(PROBLEMS).toHaveLength(5); expect(new Set(ALL.map(x => x.c.id)).size).toBe(15)
    for (const { P, c } of ALL) { expect(P.asks).toContain(c.tell); expect(P.asks).toHaveLength(4); const ids = movesFor(c).map(m => m.id); for (const i of [...c.plan, c.tempting]) expect(ids, c.id).toContain(i); expect(c.plan).not.toContain(c.tempting); expect(validateConfig(worldOf(c)), c.id).toEqual([]) }
    for (const m of MOVES) { expect(m.steps).toHaveLength(3); for (const x of [m.how, m.cost, m.monday, m.trap]) expect(x.length).toBeGreaterThan(20); if (m.source) expect(m.source.url).toMatch(/^https:\/\//); if (!m.hard) expect(m.off.length, m.id).toBeGreaterThan(0) }
  })
  test('the results shown were made by this version of the engine, for every reason and move', () => {
    expect(O.engine).toBe(ENGINE_VERSION); for (const { c } of ALL) { const o = O.causes[c.id]; expect(Object.keys(o.v).sort()).toEqual(['none', 'plan', ...movesFor(c).map(m => m.id)].sort()); expect(o.year).toHaveLength(YRUNS) }
  })
  test('for each reason the fitting plan clearly helps, for half a year and for a year, and the tempting move does not', () => {
    for (const { P, c } of ALL) { const k = P.key, Y = O.causes[c.id].year, C = cells(Y.map(r => r.map(x => Object.fromEntries(SEEN.map((q, i) => [q, x[i]])) as any)), ['none', 'plan', 'tempting']); expect(good(fx(c.id, k, 'plan')), c.id).toBe(true); expect(good(fx(c.id, k, c.tempting)), c.id + ' tempting').toBe(false); expect(good(effect(k, C.none[k]![0], C.plan[k]!, YRUNS)), c.id + ' year').toBe(true); expect(good(effect(k, C.none[k]![0], C.tempting[k]!, YRUNS)), c.id + ' tempting year').toBe(false) }
  })
  test('the same move does not work for every reason: no two reasons share one best plan and one set of effects', () => {
    for (const P of PROBLEMS) { const sig = P.causes.map(c => MOVES.map(m => O.causes[c.id].v[m.id] ? fx(c.id, P.key, m.id) : '').join()); expect(new Set(sig).size, P.id).toBe(3); expect(pattern(P, O, P.key).length).toBeGreaterThan(20) }
  })
  test('the question that matters shows something unusual, and a well-run section shows nothing unusual', () => {
    for (const { c } of ALL) { const r = read(c.tell, O.causes[c.id].facts, O.usual); if (c.id !== 'scatter') expect(r.odd, c.id).toBe(true); expect(r.head).not.toMatch(/NaN|undefined|null|Infinity/); for (const x of r.rows) expect(x.v).toBeGreaterThanOrEqual(0) }
    for (const q of Object.keys(ASKS) as (keyof typeof ASKS)[]) expect(read(q, O.usual, O.usual).odd, q).toBe(false); expect(read('urgent', O.causes.scatter.facts, O.usual).head).toContain('Only')
  })
  test('the words match the measured facts', () => {
    const f = (id: string) => O.causes[id].facts; expect(f('toomuch').flow.in / f('toomuch').flow.out).toBeGreaterThan(1.7); expect(f('admin').leads.devs * 8).toBeGreaterThan(3); expect(f('leads').leads.admin).toBeGreaterThan(.8); expect(f('oneteam').urgent.top).toBeGreaterThan(.5); expect(f('scatter').urgent.week).toBeLessThan(12); expect(f('scatter').urgent.work!).toBeLessThan(5); expect(f('scatter').urgent.done!).toBeGreaterThan(6); expect(worldOf(problem('dates').causes[1]).slots! * 2).toBe(4); expect(worldOf(problem('pile').causes[1]).slots! * 2).toBe(2)
  })
  test('no real organisation or person is named', () => { const t = ['src/content/problems.ts', 'src/ui/Strategy.tsx', 'src/coach/strategy.ts'].map(f => readFileSync(f, 'utf8')).join(' '); for (const w of ['DEWA', 'Hasbah', 'McKinsey', 'Buffett', 'Munger', 'Bezos', 'Musk', 'Huang', 'Zuckerberg']) expect(t).not.toContain(w) })
})
describe('Strategy: the year', () => {
  test('playing quarter by quarter gives the same year as one replay, also when moves change', () => {
    for (const [cid, Y] of [['narrow', [['ask', 'decline'], ['ask', 'bundle'], ['ask', 'bundle', 'lean'], ['ask']]], ['repeat', [['reserve'], ['root', 'share'], ['root'], []]], ['ext', [[], ['ask'], ['ask', 'precheck'], ['ask', 'precheck']]]] as [string, string[][]][]) { const c = ALL.find(x => x.c.id === cid)!.c, r = new YearRun(worldOf(c), YSEED); Y.forEach(m => r.step(m)); expect(metrics(r.sim), cid).toEqual(metrics(new Sim(worldOf(c), YSEED, yearDecisions(Y), true).runTo(START + YEAR * DAY))) }
  })
  test('the quarters add up to the year', () => { const c = problem('slow').causes[2], N = quarters(worldOf(c), YSEED, [c.plan], 4), y = runOne(worldOf(c), YSEED, YEAR, { name: '', decisions: yearDecisions([c.plan]) }); expect(N.reduce((a, x) => a + x.verified, 0)).toBe(y.verified); expect(N.reduce((a, x) => a + x.reworkH, 0)).toBeCloseTo(y.reworkH!, 6); expect(N[3].unfinished).toBe(y.unfinished) })
  test('thirty people, and every approval stays, with all the new rules on at once', () => {
    const c = problem('pile').causes[1], s = new Sim(worldOf(c), 9, yearDecisions([['bundle', 'decline', 'lean']])).runTo(START + YEAR * DAY); expect(s.s.people).toHaveLength(30); let n = 0, most = 0
    for (const x of Object.values(s.s.cases)) for (const id of x.tasks) { const t = s.s.tasks[id]; if (t.step !== 'slot' || !t.slotAt) continue; for (const g of ['cab', 'tcoe', 'design']) { const q = s.s.tasks[`${x.id}:${g}:v${t.version}`]; expect(q.status).toBe('done'); expect(q.doneAt!).toBeLessThanOrEqual(t.slotAt); n++ } } expect(n).toBeGreaterThan(50)
    for (const [w, L] of Object.entries(s.s.slots)) { if (+w < START) continue; const big = L.filter(i => !['small', 'patch'].includes(s.s.cases[i].type)).length; expect(big + Math.ceil((L.length - big) / 3)).toBeLessThanOrEqual(1); most = Math.max(most, L.length) } expect(most).toBe(3)
    expect(s.s.counters.declined).toBeGreaterThan(10); expect(s.s.log.some(e => e.kind === 'decline')).toBe(true)
  })
  test('the new rules are off unless chosen, and an urgent request is never turned away', () => {
    const p = baseConfig().policy; expect([p.decline, p.bundle, p.lean, baseConfig().slots]).toEqual([undefined, undefined, undefined, undefined]); const run = (d: any[]) => new Sim(worldOf(problem('pile').causes[0]), 4, d).runTo(START + 120 * DAY), a = run([]), b = run(make(['decline'])), U = (s: Sim) => s.s.order.filter(i => s.s.cases[i].urgent).sort(); expect(U(b)).toEqual(U(a)); expect(b.s.order.length).toBeLessThan(a.s.order.length); expect(a.s.counters.declined ?? 0).toBe(0)
  })
  test('the signal goes off only when the plan is not ahead of the old trend', () => {
    const N = (unfinished: number) => ({ unfinished } as Num), p: Play = { ...fresh('pile', 'narrow'), stop: 2, done: 2 }; expect(tripped(p, [N(50), N(80)], [N(50), N(81)])).toBe(true); expect(tripped(p, [N(50), N(60)], [N(50), N(81)])).toBe(false); expect(tripped({ ...p, done: 1 }, [N(50)], [N(50)])).toBe(false); expect(tripped({ ...p, stop: 0 }, [N(50), N(90)], [N(50), N(81)])).toBe(false); expect(against('attain', .5, .48)).toBe('same'); expect(against('attain', null, .4)).toBeNull(); expect(show('unfinished', 87.5)).toBe('88')
  })
})
describe('Strategy: learning', () => {
  const base: Play = { ...fresh('pile', 'narrow'), asked: ['wait'], named: 'narrow', year: [['bundle']], side: 'none', stop: 2, done: 4 }, cell = (x: Partial<Record<string, [number, number, number, number]>>) => Object.fromEntries(SEEN.map(k => [k, x[k] ?? [100, 0, 0, 0]])) as any, Y = (you = {}) => ({ cells: { none: cell({}), you: cell(you) }, n: 12 }), H = (p: Partial<Play>, trip = false, helps = true, y = Y()) => habits({ ...base, ...p }, trip, () => helps, y).map(h => h.ok)
  test('the five habits judge what was done, not luck', () => {
    expect(H({})).toEqual([true, true, true, true, true]); expect(H({ named: 'leads' })[0]).toBe(false); expect(H({ year: [['quality', 'ai']] })[1]).toBe(false); expect(H({ year: [[]] }).slice(1, 3)).toEqual([null, null])
    expect(H({ year: [['ask']] }, false, true)[2]).toBe(true); expect(H({ year: [['ask']] }, false, false)[2]).toBe(false); expect(H({ year: [['ask']], asked: ['flow'] })[2]).toBe(false)
    expect(H({ side: 'verified' })[3]).toBe(false); expect(H({ side: 'verified' }, false, true, Y({ verified: [80, -20, 0, 12] }))[3]).toBe(true); expect(H({ stop: 0 })[4]).toBe(false); expect(H({ year: [['bundle'], ['bundle'], ['bundle'], ['bundle']] }, true)[4]).toBe(false); expect(H({ year: [['bundle'], ['bundle'], ['bundle', 'decline'], ['bundle', 'decline']] }, true)[4]).toBe(true)
  })
  test('all three reasons come up before one repeats', () => { for (const P of PROBLEMS) { const S: string[] = []; for (let i = 0; i < 3; i++) S.push(pickCause(P, S)); expect(new Set(S).size).toBe(3) } })
  test('the strategy is written from the player’s own choices', () => { expect(sentence({ ...base, draft: ['bundle', 'decline'] })).toBe('The limit: the way out is narrower than the way in. This year we release small changes together and say no to the lowest-value third. We add nothing else until we see the result.'); expect(sentence({ ...base, named: null, draft: [] })).toContain('change nothing') })
  test('a small or uncertain change is never called better or worse', () => { expect(effect('unfinished', 100, [98, -2, 12, 0], 12)).toBe('none'); expect(effect('unfinished', 100, [80, -20, 8, 4], 12)).toBe('none'); expect(effect('unfinished', 100, [70, -30, 12, 0], 12)).toBe('much'); expect(effect('unfinished', 100, [130, 30, 0, 12], 12)).toBe('worse'); expect(effect('attain', .2, [.1, -.1, 0, 12], 12)).toBe('worse'); expect(median([])).toBeNull() })
  test('every move can be read in plain words', () => { for (const m of MOVES) expect(move(m.id).name).toMatch(/^[A-Z]/) })
})
