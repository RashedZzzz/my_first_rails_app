import { at0, LABEL, summarise, val, type Key, type Row, type RunSpec } from '../engine/compare'
import { buildConfig, SCENARIOS, type Level, type Opt, type Scenario, type Tag } from '../content/scenarios'
import { move, type Move } from './dials'
/** Say what you expect, and how sure you are, before you see the result. This scores the calls, never the person. */
export type Guess = Move
export type Sure = 0 | 1 | 2
export const SURE = ['A guess', 'Fairly sure', 'Sure'] as const
export interface Call { sid: string; title: string; choice: string; guess: Guess; sure: Sure; truth: Guess | null; when: number }
const MEASURE: Record<string, Key> = { reserve: 'urgentH', meeting: 'discDays', isrp: 'isrpFixH', reliable: 'topShare', copilot: 'fairLead', structure: 'fairLead', quiet: 'plannedH' }
const ASK: Partial<Record<Key, [string, string, string]>> = {
  focalDays: ['What will this do to the finish date?', 'Sooner', 'Later'], attain: ['What will this do to dates met across the section?', 'More dates met', 'Fewer dates met'], urgentH: ['What will this do to urgent work?', 'Answered faster', 'Answered slower'], discDays: ['How soon will problems come out?', 'Sooner', 'Later'],
  isrpFixH: ['What will happen to time lost on ISRP comments?', 'Less time lost', 'More time lost'], topShare: ['What will this do to how evenly work is spread?', 'More evenly', 'Less evenly'], fairLead: ['What will this do to how long requests stay open?', 'Shorter', 'Longer'], plannedH: ['What will happen to planned work?', 'More gets done', 'Less gets done'],
}
export interface Ask { q: string; a: [Guess, string][]; key: Key; test: Opt; waited: boolean }
export const RUNS = 20
const fit = (s: Scenario, o: Opt) => s.rubric.filter(t => o.tags.includes(t)).length
export const keyOf = (s: Scenario): Key => MEASURE[s.id] ?? (s.cfg?.focal || s.setup.some(a => a.type === 'inject') ? 'focalDays' : 'attain')
/** One clear question about the choice just made, always against changing nothing. */
export function question(s: Scenario, o: Opt): Ask {
  const key = keyOf(s), waited = o.id === 'wait', test = waited ? s.options.filter(x => x.id !== 'wait').sort((a, b) => fit(s, b) - fit(s, a))[0] : o, [q, up, dn] = ASK[key]!
  return { q: waited ? `You chose to wait. ${q.replace('this', `“${test.label}”`).replace('What will', 'What would').replace('How soon will problems come out?', `With “${test.label}”, how soon would problems come out?`)}` : q, a: [['better', up], ['same', 'No real change'], ['worse', dn]], key, test, waited }
}
/** Twenty versions of the same situation. The first option is always to change nothing. */
export const drillSpec = (s: Scenario, level: Level = 'standard', seed = 100): RunSpec => ({ cfg: buildConfig(s, level), seed, days: s.kind === 'study' ? Math.min(s.days, 84) : s.days, n: RUNS, variants: [{ name: 'Change nothing', decisions: [] }, ...s.options.filter(o => o.id !== 'wait').map(o => ({ name: o.label, decisions: at0(...o.actions) }))] })
export const slot = (s: Scenario, o: Opt) => 1 + s.options.filter(x => x.id !== 'wait').indexOf(o)
export const truthOf = (s: Scenario, k: Ask, rows: Row[][]): Move | null => { const S = summarise(rows), v = slot(s, k.test); return S.diffs[v][k.key].n < rows.length / 2 ? null : move(S, v, k.key) }
/** Plain words for what the twenty versions showed. */
export function explain(s: Scenario, k: Ask, rows: Row[][]): string {
  const S = summarise(rows), v = slot(s, k.test), hit = (i: number) => rows.filter(r => r[i].focalMet === 1).length, a = S.stats[v][k.key].med, b = S.stats[0][k.key].med, n = rows.length
  if (a === null || b === null) return 'The work was not finished in most versions, so this call is not scored.'
  return k.key === 'focalDays' ? `The work took ${val(k.key, a)}. Changing nothing: ${val(k.key, b)}. The date was met in ${hit(v)} of ${n} versions, and in ${hit(0)} of ${n} with no change.` : `${LABEL[k.key].n}: ${val(k.key, a)}. Changing nothing: ${val(k.key, b)}. Better in ${S.diffs[v][k.key].better} of ${n} versions, worse in ${S.diffs[v][k.key].worse}.`
}
export const right = (c: Call) => c.truth === null ? null : c.guess === c.truth
export interface Record_ { right: number; n: number; by: { sure: Sure; right: number; n: number }[]; text: string }
export function calibration(calls: Call[]): Record_ {
  const L = calls.filter(c => right(c) !== null), by = ([2, 1, 0] as Sure[]).map(sure => { const X = L.filter(c => c.sure === sure); return { sure, n: X.length, right: X.filter(c => right(c)).length } }), [hi, , lo] = by, r = L.filter(c => right(c)).length
  const text = !L.length ? 'Make your first call. Say what will happen and how sure you are.' : hi.n >= 4 && hi.right / hi.n < .7 ? `When you were sure, you were right ${hi.right} times in ${hi.n}. Ask one more question before a sure call.` : lo.n >= 4 && lo.right / lo.n > .6 ? `Your guesses were right ${lo.right} times in ${lo.n}. You can trust them a little more.` : hi.n >= 4 ? `When you were sure, you were right ${hi.right} times in ${hi.n}. Your confidence matches the results.` : `${8 - Math.min(7, L.length)} more ${8 - Math.min(7, L.length) === 1 ? 'call' : 'calls'} and a pattern may show.`
  return { right: r, n: L.length, by, text }
}
/** Three clear, different choices for a short exercise. The rest stay one click away. */
export function three(s: Scenario): Opt[] { const real = s.options.filter(o => o.id !== 'wait'), best = [...real].sort((a, b) => fit(s, b) - fit(s, a))[0], weak = [...real].sort((a, b) => fit(s, a) - fit(s, b))[0], pick = new Set([best, weak, ...real, ...s.options]); const L = [...pick].filter(Boolean).slice(0, 3); return s.options.filter(o => L.includes(o)) }
export const THEMES: { name: string; ids: string[] }[] = [
  { name: 'Keeping promises', ids: ['thursday', 'slot', 'migration', 'reopen', 't-demo', 't-uat'] }, { name: 'Pressure from above', ids: ['vp', 'partner', 'direction', 'bypass', 't-mandate', 't-blame', 't-cred'] }, { name: 'People', ids: ['absence', 'reliable', 'vendor', 'gis', 't-resign', 't-onb', 't-leads'] }, { name: 'How you run it', ids: ['reserve', 'meeting', 'isrp', 'quiet', 'copilot', 'structure', 't-orgchange'] }, { name: 'When things break', ids: ['incident', 't-outage', 'outside', 't-budget', 't-hours'] },
]
/** Next exercise: something new that practises the habit missed most often. */
export function recommend(calls: Call[], learn: Partial<Record<Tag, { met: number; miss: number }>>): Scenario {
  const done = new Set(calls.map(c => c.sid)), weak = (Object.entries(learn) as [Tag, { met: number; miss: number }][]).filter(([, v]) => v.miss > v.met).sort((a, b) => b[1].miss - b[1].met - a[1].miss + a[1].met)[0]?.[0], L = SCENARIOS.filter(s => !done.has(s.id))
  return (weak && done.size ? L.find(s => s.rubric.includes(weak)) : undefined) ?? L[0] ?? SCENARIOS.find(s => s.id === [...calls].reverse().find(c => right(c) === false)?.sid) ?? SCENARIOS[0]
}
