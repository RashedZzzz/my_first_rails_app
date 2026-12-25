import { DAY, fmtShort } from '../engine/calendar'
import { Sim } from '../engine/engine'
import { metrics } from '../engine/metrics'
import type { Action, Timed } from '../engine/types'
import { judge, type Judgement, type Opt, type Scenario, type Tag } from '../content/scenarios'
import type { Debrief } from '../reports/docs'
/** What each habit looks like in practice, and where to practise it again. */
export const PLAN: Record<Tag, { title: string; lesson: string; do: string; then: string }> = {
  owner: { title: 'Name one owner and a time', lesson: 'Work with no owner waits, even when everyone knows about it.', do: 'End your next lead meeting by repeating each owner and time aloud.', then: 'thursday' },
  tradeoff: { title: 'Say what moves', lesson: 'Every new yes is a quiet no to something else.', do: 'Reply to one new request with what it would displace.', then: 'vp' },
  early: { title: 'Share bad news early', lesson: 'A sponsor can plan around an early warning. They cannot plan around a surprise.', do: 'Send one two-line early warning this week.', then: 'absence' },
  control: { title: 'Work inside the process', lesson: 'Required steps do not get shorter under pressure. Preparation can.', do: 'Ask what evidence could be ready before the next review.', then: 'slot' },
  test: { title: 'Try small and measure', lesson: 'A change you cannot check is only an opinion.', do: 'Write down one number before you change anything.', then: 'reserve' },
  dignity: { title: 'Check the system before the person', lesson: 'Overload, unclear goals and missing access look like weak performance.', do: 'Ask one person what is stopping them, in private.', then: 'thursday' },
}
export function tagsOf(actions: Action[]): Tag[] {
  const t = new Set<Tag>(); for (const a of actions) { if (a.type === 'assign') t.add('owner'); if (a.type === 'warn') t.add('early'); if (a.type === 'renegotiate' || a.type === 'hold' || (a.type === 'scope' && a.mode !== 'absorb') || a.type === 'request') t.add('tradeoff'); if (a.type === 'policy') t.add('test') } return [...t]
}
export interface Path { id: string; label: string; sim: Sim; text: string; met: boolean | null }
export function result(sim: Sim, s: Scenario, focal?: string): { text: string; met: boolean | null } {
  const c = focal ? sim.s.cases[focal] : undefined, m = metrics(sim)
  if (s.kind === 'study' || !c) return { text: `${m.verified} verified, urgent response ${m.urgentH === null ? 'not available' : m.urgentH.toFixed(1) + ' h'}, ${Math.round(m.plannedH).toLocaleString('en')} h of planned work, ${Math.round(m.meetingH)} h in meetings.`, met: null }
  const fin = c.demoReadyAt ?? c.verifiedAt, moved = c.dueHistory.length ? ` Date moved ${c.dueHistory.length === 1 ? 'once' : c.dueHistory.length + ' times'}.` : ''
  if (fin) { const ok = c.due === undefined || fin <= c.due; return { text: `${c.type === 'demo' ? 'Ready' : 'Verified'} ${fmtShort(fin)}. ${c.due === undefined ? 'No date was set.' : ok ? 'Date met.' : `Date missed (${fmtShort(c.due)}).`}${moved}`, met: ok } }
  const late = c.due !== undefined && c.due < sim.s.t; return { text: `Not finished by ${fmtShort(sim.s.t)}. ${late ? 'Date missed.' : 'Still inside its date.'}${moved}`, met: late ? false : null }
}
/** Every choice from the same start, the same seed and the same events. */
export function paths(cfg: Sim['cfg'], seed: number, base: Timed[], start: number, s: Scenario, focal?: string): Path[] {
  return s.options.map(o => { const sim = new Sim(cfg, seed, [...base, ...o.actions.map(a => ({ t: start, a }))]).runTo(start + s.days * DAY); return { id: o.id, label: o.label, sim, ...result(sim, s, focal) } })
}
export function debriefOf(sim: Sim, s: Scenario, chosen: Opt[], asked: string[], base: Timed[], start: number, all: Path[]): Debrief & { judge: Judgement } {
  const mine = sim.decisions.slice(base.length).map(d => d.a), tags = new Set<Tag>([...chosen.flatMap(o => o.tags), ...tagsOf(mine)]), looked = mine.some(a => a.type === 'inquire') ? s.facts.filter(f => f.key).map(f => f.id).slice(0, 1) : [], seen = [...new Set([...asked, ...looked])]
  const r = result(sim, s, sim.s.focal), out: Judgement['outcome'] = s.kind === 'study' || r.met === null ? 'open' : r.met ? 'good' : 'poor', j = judge(s, { ...(chosen[0] ?? s.options[0]), tags: [...tags] }, seen, out)
  const hid = sim.s.log.filter(e => e.vis === 'hidden' && (s.kind === 'study' || e.refs.includes(sim.s.focal ?? '')) && e.t >= start - 7 * DAY).slice(0, 3).map(e => `${fmtShort(e.t)}: ${e.text}`), acts = j.missed.map(t => PLAN[t].do); if (!j.evidence) acts.unshift('Before deciding, ask one question that could change your mind.')
  const best = [...s.options].sort((a, b) => s.rubric.filter(t => b.tags.includes(t)).length - s.rubric.filter(t => a.tags.includes(t)).length)[0]
  for (const x of [`Use this wording: “${best.say}”`, 'Set a checkpoint time and keep it.', 'Write down what you expected, then check it.']) if (acts.length < 3) acts.push(x)
  return { title: s.title, choice: chosen.length ? chosen.map(o => o.label).join(', then ') : 'You acted directly on the work', verdict: `${j.text} ${r.text}`, known: [...s.known, ...s.facts.filter(f => asked.includes(f.id)).map(f => f.text)], revealed: [...s.facts.filter(f => !asked.includes(f.id)).map(f => `${f.who}: ${f.text}`), ...hid], met: [...(j.evidence ? ['Asked for evidence before deciding'] : []), ...j.met.map(t => PLAN[t].title)], missed: [...(j.evidence ? [] : ['Ask for evidence before deciding']), ...j.missed.map(t => PLAN[t].title)], actions: acts.slice(0, 3), question: s.question, lesson: s.lesson, rows: [['Your decisions', r.text], ...all.map(p => [p.label, p.text])], judge: j }
}
