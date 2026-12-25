import { DAY, START } from '../engine/calendar'
import { LABEL, val, type Key, type Row, type RunSpec, type Summary, type Variant } from '../engine/compare'
import { basePolicy, STRUCTURES } from '../engine/config'
import type { Action, Config, Policy, Structure, Timed } from '../engine/types'
/** The control room: a few plain dials over the full model. The engine does all the work; nothing here is a formula of its own. */
export interface World { demand: number; big: number; isrpTime: number; isrpBack: number; wip: number; reserve: number; margin: number; ai: number; structure: Structure }
export type DialId = Exclude<keyof World, 'structure'>
export interface Dial { id: DialId; group: string; name: string; unit: (v: number) => string; lo: number; hi: number; step: number; test: [number, number]; note: string }
const pc = (v: number) => Math.round(v * 100) + '%'
export const DIALS: Dial[] = [
  { id: 'demand', group: 'Work coming in', name: 'New requests', unit: v => `${v} a week`, lo: 1, hi: 8, step: 1, test: [2, 5], note: 'Average number of new project requests each week.' },
  { id: 'big', group: 'Work coming in', name: 'Large projects', unit: v => `${pc(v)} of requests`, lo: 0, hi: .6, step: .05, test: [.1, .4], note: 'How many of the new requests are substantial use cases. They take longer, so fewer dates fall due inside 12 weeks.' },
  { id: 'isrpTime', group: 'Approvals', name: 'ISRP review time', unit: v => `${v} h a day`, lo: 1, hi: 8, step: .5, test: [2, 6], note: 'Hours a day the reviewers have for your items. You can ask, they decide.' },
  { id: 'isrpBack', group: 'Approvals', name: 'Sent back by ISRP', unit: v => `${pc(v)} of submissions`, lo: 0, hi: .6, step: .05, test: [.05, .4], note: 'Share of submissions returned with comments.' },
  { id: 'wip', group: 'Your people', name: 'Active jobs each', unit: v => `up to ${v}`, lo: 1, hi: 6, step: 1, test: [1, 5], note: 'How many jobs one developer may keep open.' },
  { id: 'reserve', group: 'Your people', name: 'Held for urgent work', unit: v => `${pc(v)} of developers`, lo: 0, hi: .5, step: .05, test: [0, .3], note: 'They take urgent work first, and small jobs when it is quiet.' },
  { id: 'margin', group: 'How you run it', name: 'Safety margin on dates', unit: v => v ? `+${pc(v)} time` : 'none', lo: 0, hi: 1, step: .1, test: [0, .5], note: 'Extra time leads add before they promise a date. Work does not get faster.' },
  { id: 'ai', group: 'How you run it', name: 'Coding assistant', unit: v => `${pc(v)} of developers`, lo: 0, hi: 1, step: .1, test: [0, 1], note: 'Approved tools only. Faster coding, more to review (assumed).' },
]
export const TEAMS: [Structure, string][] = (Object.keys(STRUCTURES) as Structure[]).map(k => [k, STRUCTURES[k].name.replace(' (current)', '').replace('Hybrid: projects plus shared review', 'Projects with shared review')])
export const rnd = (v: number) => Math.round(v * 100) / 100
/** Reads the dials from the numbers and rules in force. */
export const readWorld = (cfg: Config, rules: Partial<Policy> = {}): World => { const P = { ...cfg.policy, ...rules }; return { demand: rnd((cfg.demand[0] + cfg.demand[1]) / 2), big: rnd(cfg.mix[2]), isrpTime: rnd(cfg.isrpBudget / 60), isrpBack: rnd(cfg.isrpReturn), wip: P.wip, reserve: rnd(P.reserve), margin: rnd(P.margin ?? 0), ai: rnd(P.ai), structure: P.structure } }
export const changed = (a: World, b: World) => (Object.keys(a) as (keyof World)[]).filter(k => a[k] !== b[k])
/** Rules that differ from the standard section, so any world can be rebuilt as one dated decision with its real cost. */
export const rulesOf = (p: Policy): Partial<Policy> => { const B = basePolicy() as unknown as Record<string, unknown>; return Object.fromEntries(Object.entries(p).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(B[k] ?? (k === 'margin' ? 0 : undefined)))) as Partial<Policy> }
/** Turns dials into engine numbers and one policy decision. Untouched dials leave the engine exactly as it was. */
export function build(cfg: Config, rules: Partial<Policy>, w: World): { cfg: Config; rules: Partial<Policy> } {
  const o = readWorld(cfg, rules), c = { ...cfg }, r: Partial<Policy> = { ...rules }
  if (w.demand !== o.demand) { const d = Math.min(2, w.demand); c.demand = [w.demand - d, w.demand + d] }
  if (w.big !== o.big) { const rest = cfg.mix[0] + cfg.mix[1] || 1, f = (1 - w.big) / rest; c.mix = [cfg.mix[0] * f, cfg.mix[1] * f, w.big] }
  if (w.isrpTime !== o.isrpTime) c.isrpBudget = w.isrpTime * 60; if (w.isrpBack !== o.isrpBack) c.isrpReturn = w.isrpBack
  if (w.wip !== o.wip) r.wip = w.wip; if (w.reserve !== o.reserve) r.reserve = w.reserve; if (w.margin !== o.margin) r.margin = w.margin; if (w.ai !== o.ai) r.ai = w.ai; if (w.structure !== o.structure) r.structure = w.structure
  return { cfg: c, rules: r }
}
export interface Shock { id: string; name: string; line: string; actions: Action[] }
/** One surprise at a time, always in the third week. */
export const SHOCKS: Shock[] = [
  { id: 'vp', name: 'A compulsory VP request', line: 'A new showcase must be ready in nine weeks.', actions: [{ type: 'inject', spec: { id: 'SHOCK', name: 'Executive showcase', portfolio: 'wave', ctype: 'intermediate', effortH: 60, dueDays: 45, urgent: true, sponsor: 'VP office', influence: 1 } }] },
  { id: 'away', name: 'Your specialist is away', line: 'The integration specialist is away for three weeks.', actions: [{ type: 'leave', person: 'specialist', days: 15 }] },
  { id: 'isrp', name: 'ISRP slows down', line: 'Reviews run at half speed for four weeks.', actions: [{ type: 'gate', gate: 'isrp', days: 20, mult: .5 }] },
  { id: 'break', name: 'A live service breaks', line: 'A production problem needs a patch and every approval again.', actions: [{ type: 'incident', hours: 30 }] },
  { id: 'hours', name: 'Shorter working days', line: 'Six hours a day for four weeks.', actions: [{ type: 'hours', hours: 6, days: 20 }] },
  { id: 'rush', name: 'Four requests in one week', line: 'Four new projects arrive on the same Monday.', actions: (['wave', 'bridge', 'horizon', 'workshop'] as const).map((p, i) => ({ type: 'inject' as const, spec: { id: 'RUSH' + i, name: `Rush request ${i + 1}`, portfolio: p, ctype: 'intermediate' as const, effortH: 60, dueDays: 45 } })) },
]
export const SHOCK_AT = START + 14 * DAY
export function variant(name: string, cfg: Config, rules: Partial<Policy>, w: World, shock?: string | null): Variant {
  const x = build(cfg, rules, w), decisions: Timed[] = Object.keys(x.rules).length ? [{ t: START, a: { type: 'policy', patch: x.rules, label: 'Rules in force' } }] : [], S = SHOCKS.find(s => s.id === shock); S?.actions.forEach(a => decisions.push({ t: SHOCK_AT, a })); return { name, decisions, cfg: x.cfg }
}
export const PRESETS: { name: string; line: string; w: Partial<World> }[] = [
  { name: 'Busy quarter', line: 'Twice the requests, more of them large', w: { demand: 6, big: .35 } }, { name: 'Slow ISRP', line: 'Half the review time, more sent back', w: { isrpTime: 2, isrpBack: .35 } }, { name: 'Focused team', line: 'Two jobs each, honest dates', w: { wip: 2, margin: .3 } },
]
/** The three numbers the control room watches. */
export const WATCH: { k: Key; n: string; d: string; max: number; good: 1 | -1 | 0 }[] = [
  { k: 'attain', n: 'Dates met', d: 'Of every date that fell due in 12 weeks', max: 1, good: 1 }, { k: 'fairLead', n: 'Time open', d: 'Average days a request was open in the 12 weeks, finished or not', max: 60, good: -1 }, { k: 'util', n: 'Team time in use', d: 'The rest is waiting for work or answers', max: 1, good: 0 },
]
export type Move = 'better' | 'worse' | 'same'
/** A change counts only if it is common across runs and large enough to notice. */
export function move(S: Summary, v: number, k: Key): Move { const d = S.diffs[v][k], b = Math.abs(S.stats[0][k].med ?? 0), big = Math.abs(d.med ?? 0) >= Math.max(1e-9, .03 * b); if (!d.n || !big) return 'same'; return d.better >= .7 * d.n ? 'better' : d.worse >= .7 * d.n ? 'worse' : 'same' }
export function sayWorld(S: Summary): { text: string; tone: Move | 'mixed' } {
  const a = move(S, 1, 'attain'), f = move(S, 1, 'fairLead'), v = move(S, 1, 'verified'), st = S.stats, n = S.n, t = (k: Key) => { const a = st[1][k].med!, b = st[0][k].med!, r = k !== 'attain' && Math.round(a) !== Math.round(b); return `${val(k, r ? Math.round(a) : a)}, was ${val(k, r ? Math.round(b) : b)}` }, bits: [Move, string][] = []
  if (a !== 'same') bits.push([a, `you would probably meet ${a === 'better' ? 'more' : 'fewer'} dates (${t('attain')})`]); if (v !== 'same') bits.push([v, `deliver ${v === 'better' ? 'more' : 'less'} (${t('verified')})`]); if (f !== 'same') bits.push([f, `${f === 'better' ? 'close requests sooner' : 'keep requests open longer'} (${t('fairLead')})`])
  if (!bits.length) return { text: 'About the same as today. The gaps are within normal luck.', tone: 'same' }
  const g = bits.filter(b => b[0] === 'better'), w = bits.filter(b => b[0] === 'worse'), j = (x: typeof bits) => x.length < 2 ? x[0]?.[1] ?? '' : x.slice(0, -1).map(b => b[1]).join(', ') + ' and ' + x.at(-1)![1], up = (s: string) => s[0].toUpperCase() + s.slice(1), fix = (s: string) => s.startsWith('you') ? s : 'you would probably ' + s
  return { text: up(fix(j(g.length ? g : w))) + (g.length && w.length ? `, but ${j(w).replace('you would probably ', '')}` : '') + '.' + (n < 20 ? ' Still counting.' : ''), tone: g.length && w.length ? 'mixed' : g.length ? 'better' : 'worse' }
}
/** Every dial moved low and high, one at a time, from the player's own settings. */
export function rankSpec(cfg: Config, rules: Partial<Policy>, w: World, seed: number, days: number, n: number, shock?: string | null): RunSpec {
  return { cfg, seed, days, n, variants: DIALS.flatMap(d => d.test.map(v => variant(`${d.id}:${v}`, cfg, rules, { ...w, [d.id]: v }, shock))) }
}
export interface Rank { d: Dial; lo: number; hi: number; swing: number; clear: boolean; yours: boolean }
const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length ? b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 : 0 }
export function rankDials(rows: Row[][], k: Key): Rank[] {
  return DIALS.map((d, i) => { const P = rows.map(r => [r[i * 2][k], r[i * 2 + 1][k]]).filter((x): x is [number, number] => x[0] !== null && x[1] !== null), D = P.map(([a, b]) => b - a), lo = med(P.map(p => p[0])), hi = med(P.map(p => p[1])), up = D.filter(x => x > 1e-9).length, dn = D.filter(x => x < -1e-9).length, swing = med(D), base = Math.max(1e-9, Math.abs(lo + hi) / 2); return { d, lo, hi, swing, clear: Math.max(up, dn) >= .7 * D.length && Math.abs(swing) >= .03 * base, yours: !d.group.startsWith('Work') && !d.group.startsWith('Appr') } }).sort((a, b) => Number(b.clear) - Number(a.clear) || Math.abs(b.swing) - Math.abs(a.swing))
}
export function sayRank(R: Rank[], k: Key): string { const c = R.filter(r => r.clear), mine = c.find(r => r.yours), nm = LABEL[k].n.toLowerCase(); return !c.length ? `No dial moved ${nm} clearly. Luck was larger than any of them.` : `${c[0].d.name} moves ${nm} most.${mine && mine !== c[0] ? ` Of the things you control, it is ${mine.d.name.toLowerCase()}.` : !mine ? ' None of the dials you control moved it clearly.' : ' It is in your hands.'}` }
export { val, pc }
