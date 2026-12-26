import { verdicts, type HardCell, type Verdict } from '../coach/hard'
import { CALLS, chosen, type Answer, type HardCall, type Situation } from '../content/hard'
import { Tbl } from './bits'
import { useGame } from './store'
import { RES } from './states'
const N = RES.hard.n, SIGN: Record<Verdict, [string, string]> = { best: ['✓', 'Works best here'], less: ['–', 'Helps less here'], none: ['✗', 'Does not help here'] }
export const nb = (x: number | null, d = 1) => x === null ? 'none' : String(+x.toFixed(d))
/** What one answer led to, in words. */
export function told(c: HardCall, s: Situation, a: Answer, x: HardCell): string {
  if (c.measure === 'kept') return `${a.part ? 'Promised part live in time' : 'Promise kept'} in ${x.kept} of ${N} versions. ${x.days === null ? 'Often not live after 30 weeks.' : `${a.part ? 'First part live' : 'Live'} after about ${Math.round(x.days / 7)} weeks.`}`
  if (c.measure === 'big') return `${nb(x.big)} projects finished in half a year.${a.id === c.still ? '' : ` More than changing nothing in ${x.up} of ${N} versions.`}`
  const late = s.list?.some(r => r.due) && x.fixed * 4 < N * 3; return `${x.use} points earned, ${nb(x.live)} of the twelve live.${s.list?.some(r => r.due) ? late ? ` The fixed date is missed in ${N - x.fixed} of ${N} versions.` : ` The fixed date is met in ${x.fixed} of ${N} versions.` : ''}`
}
const size = (c: HardCall, x: HardCell) => c.measure === 'kept' ? x.kept : c.measure === 'big' ? x.big : x.use
const HEAD: Record<HardCall['measure'], [string, string]> = { kept: ['Versions in which the promise was kept', `Out of ${N}. Each version is the same section with other luck. A promise that is kept much later helps less.`], big: ['Projects finished in half a year', `The middle of ${N} versions.`], use: ['Points earned in half a year', `Each request earns its value for every week it is live. The middle of ${N} versions.`] }
export function HardCards() {
  const H = useGame().hard
  return <section className="hc-pick"><h2>Three hard calls</h2><p className="muted">One question each. The same answer can be right in one situation and wrong in the next.</p><div className="hc-cards">{CALLS.map(c => <article key={c.id} className="panel"><p className="ey">{c.who}</p><blockquote>“{c.asks}”</blockquote><h3 className="hc-t">{c.title}</h3><div className="run"><button className="go" onClick={() => H.open(c.id)}>{H.met(c.id) ? 'Play again' : 'Decide'}<span className="sr">: {c.title}</span></button><small>{H.met(c.id) ? `You have met ${H.met(c.id)} of 3 situations` : '3 situations, 2 minutes each'}</small></div></article>)}</div></section>
}
export function Hard() {
  const H = useGame().hard, c = H.call, s = H.sit
  return <div className="s-case hc" key={c.id + s.id + H.shown}><div className="exh s-top"><button className="link" onClick={() => H.leave()}>All decisions</button><span className="muted">Situation {H.at + 1} of 3</span><span /></div>{H.shown ? <Result c={c} s={s} /> : <Ask c={c} s={s} />}</div>
}
function Ask({ c, s }: { c: HardCall; s: Situation }) {
  const H = useGame().hard
  return <div className="exb"><div className="left"><h1 tabIndex={-1}>{c.title}</h1><p className="s-say"><small>{c.who}</small>“{c.asks}”</p><h2>What you know</h2><ul className="hc-f">{s.clues.map(x => <li key={x}>{x}</li>)}</ul>
    {s.list && <details className="hc-list"><summary>See the twelve requests</summary><Tbl head={['Request', 'Value', 'Hours', 'How loud']} right={[1, 2]} rows={s.list.map(r => [r.name + (r.due ? ' (date set by law)' : ''), r.value, r.h, r.loud >= .7 ? 'Very senior sponsor' : r.loud >= .4 ? 'Asks often' : 'Quiet'])} /></details>}</div>
    <section className="panel"><h2>{c.q}</h2><div className="choices" role="group" aria-label={c.q}>{c.answers.map(a => <button key={a.id} className="choice" aria-pressed={H.pick === a.id} onClick={() => H.choose(a.id)}><b>{a.name}</b><small>{a.cost}{a.id === 'date' && c.id === 'push' ? ` You would say ${Math.round(s.honest! / 5)} weeks.` : ''}</small></button>)}</div><div className="run"><button className="go" disabled={!H.pick} onClick={() => H.answer()}>This is my answer</button>{!H.pick && <span className="muted">Pick one.</span>}</div></section></div>
}
function Result({ c, s }: { c: HardCall; s: Situation }) {
  const H = useGame().hard, X = H.cells, V = verdicts(c, X, N), me = c.answers.find(a => a.id === H.pick)!, v = V[me.id], m = Math.max(1, c.measure === 'kept' ? N : 0, ...c.answers.map(a => size(c, X[a.id]))), first = s.best.includes(me.id)
  return <><h1 className="s-h" tabIndex={-1}>{first ? 'A good answer here' : v === 'less' ? 'It helps, but there is a better answer here' : 'This answer does not work here'}</h1><div className="exb"><section className="panel"><p className="big"><b>{me.name}{/[.”]$/.test(me.name) ? '' : '.'}</b> {told(c, s, me, X[me.id])}</p>
    <figure className="chart"><figcaption><div><b>{HEAD[c.measure][0]}</b><small>{HEAD[c.measure][1]}</small></div></figcaption><ul className="hc-bars">{c.answers.map(a => <li key={a.id} className={a.id === me.id ? 'mine' : ''} data-tip={told(c, s, a, X[a.id])} tabIndex={0}><span>{a.name}{a.id === me.id && <small>Your answer</small>}</span><span className="hc-tr"><i style={{ width: `${(size(c, X[a.id]) / m) * 100}%` }} /></span><b>{nb(size(c, X[a.id]))}</b><em className={V[a.id]}><i aria-hidden="true">{SIGN[V[a.id]][0]}</i>{SIGN[V[a.id]][1]}</em></li>)}</ul></figure>
    {s.list && <p className="muted">You started: {me.id === 'all' ? 'all twelve' : chosen(s, me.id).map(i => s.list!.find(r => r.id === i)!.name).join(', ')}.</p>}</section>
    <section className="panel"><p className="ey">The fact that decides</p><h2>{s.clues[s.tell]}</h2><p>{s.why}</p><div className="todo"><small>Say it like this</small><p>{s.say}</p></div><p className="s-les">{c.rule}</p><div className="run"><button className="go" onClick={() => H.next()}>Next situation</button><button onClick={() => H.retry()}>Answer again</button></div></section></div>
    <section className="hc-grid"><h2>The same answers in other situations</h2><div className="tw"><table className="s-grid"><thead><tr><th scope="col">Answer</th>{c.situations.map(q => <th key={q.id} scope="col" className={q.id === s.id ? 'at' : ''}>{q.id === s.id && <small>You are here</small>}{q.name}</th>)}</tr></thead><tbody>{c.answers.map(a => <tr key={a.id}><th scope="row">{a.name}</th>{c.situations.map(q => { const Y = RES.hard.cells[c.id][q.id], w = verdicts(c, Y, N)[a.id]; return <td key={q.id} className={{ best: 'much fit', less: 'some', none: '' }[w]}><span data-tip={told(c, q, a, Y[a.id])} tabIndex={0}><i aria-hidden="true">{SIGN[w][0]}</i>{SIGN[w][1]}</span></td> })}</tr>)}</tbody></table></div>
      <div className="two2 hc-two"><div><b>How to do it</b><ol>{c.steps.map(x => <li key={x}>{x}</li>)}</ol></div><div><b>The trap</b><p>{c.trap}</p>{c.source ? <p className="s-src">Further reading: {c.source.by}, “{c.source.title}”. {c.source.says} <span>{c.source.url}</span> {SEEN_NOTE}</p> : <p className="s-src">Common management practice. No study is claimed.</p>}</div></div></section></>
}
export const SEEN_NOTE = 'Seen in a web search. The page itself was not opened, so read it before you quote it.'
