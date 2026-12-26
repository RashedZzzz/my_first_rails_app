import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import raw from '../src/content/results.json'
import { validateConfig } from '../src/engine/config'
import { DAY, START } from '../src/engine/calendar'
import { Sim } from '../src/engine/engine'
import { ENGINE_VERSION } from '../src/engine/types'
import { learned, newSection, PATHS, profile, stageOf, teaching, TESTS, type GrowData, type Half } from '../src/coach/grow'
import { callOf, HRUNS, setting, verdicts, type HardData } from '../src/coach/hard'
import { SIZES, truth, WAYS, world, type TrackData } from '../src/coach/track'
import { HABITS, SELF, STAGES } from '../src/content/grow'
import { CALLS, chosen } from '../src/content/hard'
import { MOVES } from '../src/content/problems'
import { GOODS, LIKE, WAY, WHYS } from '../src/content/track'
import { Follow, Grower, HardCalls } from '../src/ui/states'
const R = raw as unknown as { engine: string; hard: HardData; grow: GrowData; track: TrackData }, ALL = CALLS.flatMap(c => c.situations.map(s => ({ c, s }))), V = (c: (typeof CALLS)[0], s: { id: string }) => verdicts(c, R.hard.cells[c.id][s.id], R.hard.n)
describe('Three hard calls', () => {
  test('stored results belong to this engine and cover every answer', () => { expect(R.engine).toBe(ENGINE_VERSION); expect(R.hard.n).toBe(HRUNS); for (const { c, s } of ALL) expect(Object.keys(R.hard.cells[c.id][s.id])).toEqual(c.answers.map(a => a.id)) })
  test('the answers called best are the ones the results call best', () => { for (const { c, s } of ALL) expect(c.answers.map(a => a.id).filter(a => V(c, s)[a] === 'best'), `${c.id} ${s.id}`).toEqual(s.best) })
  test('no single answer about pushing back or moving people is right every time', () => { for (const id of ['push', 'people']) { const c = callOf(id); for (const a of c.answers) expect(c.situations.every(s => s.best.includes(a.id)), a.id).toBe(false) } })
  test('changing nothing is never the hidden winner, except where the work waits for approval', () => { for (const { c, s } of ALL) expect(s.best.includes(c.still), `${c.id} ${s.id}`).toBe(s.id === 'queue') })
  test('the clues are true: quick approvals, long queues, spare hours', () => {
    for (const { c, s } of ALL) { const L = R.hard.look[c.id][s.id], t = s.clues.join(' '); if (t.includes('Approvals are quick')) expect(L.approvals, s.id).toBeLessThan(20); if (/queue|wait for weeks/.test(t)) expect(L.approvals, s.id).toBeGreaterThan(35); if (t.includes('Your developers have spare hours')) expect(L.spare).toBeGreaterThan(.4); if (t.includes('No team has many spare hours')) expect(L.spare).toBeLessThan(.15); expect(s.clues).toHaveLength(3); expect(s.clues[s.tell]).toBeTruthy() }
  })
  test('the first weeks look the way the clues say', () => {
    const idle = (id: string, sid: string) => { const s = callOf(id).situations.find(x => x.id === sid)!, out: Record<string, number[]> = {}; for (let i = 0; i < 4; i++) { const S = new Sim(setting(s), 900 + i, [], true); for (const d of [8, 22, 36]) { S.runTo(START + d * DAY + 120); for (const p of S.s.people) if (p.role === 'dev') (out[p.team] ??= []).push(p.cur ? 0 : 1) } } return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length])) }
    const hands = idle('people', 'hands'); expect(hands.horizon).toBeLessThan(.1); for (const t of ['wave', 'bridge', 'workshop']) expect(hands[t], t).toBeGreaterThan(.2); const both = Object.entries(idle('people', 'both')); for (const [t, x] of both) expect(x, t).toBeLessThan(.25); expect(both.reduce((a, [, x]) => a + x, 0) / 4).toBeLessThan(.15); expect(idle('push', 'full').horizon).toBeLessThan(.1)
  })
  test('settings are allowed, thirty people, and an approval is never skipped', () => {
    for (const { c, s } of ALL) { expect(validateConfig(setting(s)), s.id).toEqual([]); for (const a of c.answers) for (const x of [...(c.trigger?.(s, a) ?? []), ...a.on(s)].map(x => 'a' in x ? x.a : x)) expect(['inject', 'priority', 'hold', 'move', 'policy'], a.id).toContain(x.type) }
    const c = callOf('push'), s = c.situations[0], S = new Sim(setting(s), 901, [...c.trigger!(s, c.answers[1]), ...c.answers[1].on(s)].map(x => 't' in x ? x : { t: START + 7 * DAY, a: x }), true).runTo(START + 217 * DAY), f = S.s.cases.FOC; expect(S.s.people).toHaveLength(30); expect(f.verifiedAt).toBeDefined(); const gates = f.tasks.map(i => S.s.tasks[i]).filter(t => t.kind === 'gate' && t.version === f.version); expect(gates.length).toBeGreaterThan(5); for (const t of gates) { expect(t.status, t.step).toBe('done'); expect(t.doneAt!, t.step).toBeLessThanOrEqual(f.verifiedAt!) }
  })
  test('four requests are chosen, by voice, by value for the work, or with the fixed date first', () => { const [agree, quiet, legal] = callOf('no').situations; for (const s of [agree, quiet, legal]) { expect(s.list).toHaveLength(12); expect(chosen(s, 'all')).toHaveLength(12); for (const a of ['loud', 'ratio', 'date']) expect(chosen(s, a)).toHaveLength(4) } expect(chosen(agree, 'loud').sort()).toEqual(chosen(agree, 'ratio').sort()); expect(chosen(quiet, 'ratio')).not.toContain('R1'); expect(chosen(legal, 'date')[0]).toBe('R5'); expect(chosen(legal, 'ratio')).not.toContain('R5') })
})
describe('Growing a section', () => {
  test('five stages, eleven habits, four tests in order', () => { expect(STAGES.map(s => s.n)).toEqual([1, 2, 3, 4, 5]); expect(HABITS).toHaveLength(11); for (const n of [2, 3, 4, 5]) expect(HABITS.some(h => h.stage === n)).toBe(true); expect(TESTS).toHaveLength(4) })
  test('a stage counts only when the earlier ones are passed', () => { const h = (x: Partial<Half>): Half => ({ found: 2, attain: .7, out: 60, in: 60, open: 30, days: 120, twice: .1, urgent: 1, ...x }); expect(stageOf(h({}))).toBe(5); expect(stageOf(h({ days: 200 }))).toBe(4); expect(stageOf(h({ attain: .2 }))).toBe(3); expect(stageOf(h({ out: 30 }))).toBe(2); expect(stageOf(h({ found: 9 }))).toBe(1); expect(stageOf(h({ found: null, attain: null }))).toBe(1) })
  test('teaching time is shared: one habit takes 4 weeks, four take 16, and later ones wait their turn', () => { expect(learned([['owner']]).owner).toBe(4); const four = learned([['owner', 'lean', 'decline', 'margin']]); expect(Object.values(four)).toEqual([16, 16, 16, 16]); expect(learned([['owner'], ['lean']]).lean).toBe(30); expect(learned([['owner', 'ai']], ['ai'])).toEqual({ ai: 0, owner: 4 }); expect(teaching([['owner']])).toEqual([0, 1, 2, 3]); expect(learned([[], [], [], [], [], HABITS.map(h => h.id)]).owner).toBeUndefined() })
  test('what the ready paths say is what the results show', () => {
    const S = Object.fromEntries(PATHS.map(p => [p.id, R.grow.paths[p.id].map(stageOf)])), P = R.grow.paths, first = (id: string, n: number) => { const i = S[id].findIndex(x => x >= n); return i < 0 ? 9 : i }
    expect(S.none.every(x => x === 1)).toBe(true); expect(P.none[5].open).toBeGreaterThan(P.none[0].open * 3); expect(P.none[5].attain).toBe(0); expect(first('ai', 4) - first('fast', 4)).toBe(2); expect(S.slow[5]).toBeLessThan(4); expect(S.all.slice(0, 2)).toEqual([1, 1]); expect(Object.values(learned(PATHS.find(p => p.id === 'all')!.path)).every(w => w === 44)).toBe(true)
    expect(S.fast[5]).toBe(5); for (const id of ['none', 'ai', 'slow', 'all', 'step']) expect(Math.max(...S[id]), id).toBeLessThan(5); for (const x of ['step']) for (let q = 1; q < 6; q++) expect(S[x][q], x).toBeGreaterThanOrEqual(S[x][q - 1])
  })
  test('the lesson of the paths is not only luck: fewest open projects in every half-year, and how often a version ends high is shown', () => { const P = R.grow.paths; for (const id of ['none', 'ai', 'slow', 'all', 'step']) for (let q = 0; q < 6; q++) expect(P.fast[q].open, `${id} ${q}`).toBeLessThanOrEqual(P[id][q].open); expect(R.grow.high.none).toBe(0); for (const p of PATHS) expect(R.grow.high[p.id]).toBeLessThanOrEqual(R.grow.n); expect(Math.min(R.grow.high.step, R.grow.high.fast, R.grow.high.all)).toBeGreaterThan(R.grow.n / 2) })
  test('a new section is allowed, has thirty people and starts with none of the habits', () => { expect(validateConfig(newSection())).toEqual([]); const s = new Sim(newSection(), 1, [], true); expect(s.s.people).toHaveLength(30); expect(s.s.policy.owners).toBe(false); expect(s.s.policy.margin).toBeLessThan(0); expect(new Sim(newSection(['owner', 'margin']), 1, [], true).s.policy.owners).toBe(true) })
  test('the self-check finds the first weak link, never a grade for people', () => { expect(profile([0, 0, 0, 0, 0, 0])).toMatchObject({ stage: 1, have: [], next: { id: 'see' } }); expect(profile([3, 3, 3, 3, 3, 3])).toMatchObject({ stage: 5, next: undefined, good: 6 }); expect(profile([3, 3, 3, 0, 3, 3])).toMatchObject({ stage: 3, next: { id: 'dates' } }); expect(profile([2, 1, 3, 3, 3, 3])).toMatchObject({ stage: 2, next: { id: 'choose' } }); expect(profile([2, 2, 2, 2, 2, 2]).next?.id).toBe('see'); for (const s of SELF) { expect(s.a).toHaveLength(4); expect(s.gives).toHaveLength(4) } })
})
describe('Following many projects', () => {
  test('the section has thirty people and the number of projects you ask for', () => { for (const n of [10, 34, 60]) { expect(validateConfig(world(n)), String(n)).toEqual([]); const s = new Sim(world(n), 5, [], true).runTo(START + 60 * DAY); expect(s.s.people).toHaveLength(30); expect(Math.abs(truth(s).length - n)).toBeLessThanOrEqual(3) } })
  test('what the page says is what the results show', () => {
    const T = R.track.sizes; for (const n of SIZES) for (const w of WAYS) for (const k of ['right', 'blind', 'you', 'team'] as const) expect(T[n][w][k], `${n} ${w} ${k}`).not.toBeNull()
    expect(T[60].mix.blind! / T[10].mix.blind!).toBeGreaterThan(2.5); expect(Math.abs(T[60].rule.blind! - T[10].rule.blind!)).toBeLessThan(.5); expect(T[34].rule.blind!).toBeLessThan(T[34].mix.blind! * .6); expect(T[34].rule.you!).toBeLessThan(T[34].mix.you! / 4)
    for (const n of SIZES) expect(Math.abs(T[n].rule.verified! - T[n].mix.verified!) / T[n].mix.verified!, 'finished').toBeLessThan(.05) // seeing is not fixing
  })
  test('every source says honestly whether its page was read', () => { const L = [...GOODS.map(g => g.source), ...STAGES.flatMap(s => s.source ? [s.source] : []), ...CALLS.flatMap(c => c.source ? [c.source] : []), ...MOVES.flatMap(m => m.source ? [m.source] : [])]; expect(L.filter(s => s.read)).toHaveLength(9); for (const s of L) { if (s.read) expect(s.read).toMatch(/^\d+ \w+ 20\d\d$/); expect(!!s.read, s.url).toBe(/basecamp\.com|handbook\.gitlab\.com|dora\.dev|commoncog\.com/.test(s.url)) } })
  test('every way, reason and practice is written out', () => { expect(WAY.map(w => w.id)).toEqual(WAYS); expect(WHYS).toHaveLength(3); for (const g of GOODS) { expect(g.source.url).toMatch(/^https:\/\//); for (const x of [g.d, g.monday, g.trap]) expect(x.length).toBeGreaterThan(20) } expect(LIKE[0].w.n).toBe(34) })
})
describe('What is kept between visits', () => {
  const no = () => {}
  test('damaged or old data is ignored', () => {
    for (const j of [undefined, null, 5, 'x', {}, { id: 'gone', at: 9, log: { 'push.full': 'zzz' } }, { id: 'push', at: 7 }]) { const h = new HardCalls(no); expect(() => h.read(j)).not.toThrow(); expect(h.id).toBeNull(); expect(h.log).toEqual({}) }
    for (const j of [undefined, null, { w: { n: 'many', log: 9, say: null }, way: 'x', tab: 'y' }]) { const f = new Follow(no, no, no); f.read(j); expect(f.w).toEqual({ n: 34, log: .8, say: .3 }); expect([f.way, f.tab]).toEqual(['mix', 'ways']) }
    for (const j of [undefined, null, { ans: [9, 'a'], path: [['owner', 'bad'], ['owner', 'lean'], 7], draft: ['lean', 'ai'], have: 3 }]) { const g = new Grower(no, no, no); expect(() => g.read(j)).not.toThrow(); expect(g.ans.every(a => a === null)).toBe(true); if (j) { expect(g.path).toEqual([['owner'], ['lean'], []]); expect(g.draft).toEqual(['ai']) } }
  })
  test('what is kept can be read back', () => { const h = new HardCalls(no); h.read({ id: 'no', at: 2, pick: 'date', shown: true, log: { 'no.legal': 'date' } }); const k = new HardCalls(no); k.read(JSON.parse(JSON.stringify(h.state))); expect(k.state).toEqual(h.state); expect(k.met('no')).toBe(1) })
  test('nothing from the real world is in the new texts', () => { const t = ['hard', 'grow', 'track'].map(f => readFileSync(`src/content/${f}.ts`, 'utf8')).join(' ') + ['Hard', 'Grow', 'Track'].map(f => readFileSync(`src/ui/${f}.tsx`, 'utf8')).join(' ') + readFileSync('src/reports/tracker.ts', 'utf8'); expect(t).not.toMatch(/dewa|hasbah|mckinsey|dubai/i) })
})
