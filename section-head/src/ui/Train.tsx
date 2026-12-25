import { useState } from 'react'
import { LABEL, summarise, val, type Row } from '../engine/compare'
import type { Pid } from '../engine/types'
import { calibration, explain, recommend, right, SURE, THEMES, three, type Sure } from '../coach/calls'
import { PLAN } from '../coach/episode'
import { SCENARIOS, TAGS, type Scenario, type Tag } from '../content/scenarios'
import { Chart } from './bits'
import { EpisodePanel } from './Episode'
import { Figure } from './Floor'
import { useGame, type Drill } from './store'
const byId = (id: string) => SCENARIOS.find(s => s.id === id)!, SPOT = ['wave', 'bridge', 'horizon', 'workshop'] as Pid[]
/** A record of calls, not a grade of the person. */
function Record() {
  const g = useGame(), C = calibration(g.calls)
  return <div className="record"><p className="rt">{C.n ? <><b>{C.right} of {C.n}</b> calls right</> : <b>Your calls</b>}</p>{C.by.map(b => <div key={b.sure} className="rr"><span>{SURE[b.sure]}</span><span className="pips" aria-hidden="true">{Array.from({ length: Math.max(8, Math.min(14, b.n)) }, (_, i) => <i key={i} className={i < b.right ? 'on' : i < b.n ? 'no' : ''} />)}</span><em>{b.n ? `${b.right} of ${b.n}` : 'none yet'}</em></div>)}<p className="rn">{C.text}</p></div>
}
export function Train() { const g = useGame(); return g.drill ? <Exercise d={g.drill} key={g.drill.s.id + g.drill.level} /> : <Gym /> }
function Gym() {
  const g = useGame(), next = recommend(g.calls, g.learn), last = new Map(g.calls.map(c => [c.sid, right(c)])), H = (Object.keys(TAGS) as Tag[]).map(t => ({ t, ...(g.learn[t] ?? { met: 0, miss: 0 }) }))
  return <div className="train"><header className="hero"><div className="hin"><div className="hl"><h1>Say what will happen. Then find out.</h1><p className="hs">A real situation, one choice, one prediction. About two minutes each.</p><button className="go" onClick={() => g.startDrill(next)}>{g.calls.length ? 'Next' : 'Start'}: {next.title}</button></div><Record /></div></header>
    <div className="gym"><div className="themes">{THEMES.map(t => <section key={t.name}><h2>{t.name}</h2>{t.ids.map(id => { const s = byId(id), r = last.get(id); return <button key={id} className="ex" onClick={() => g.startDrill(s)} data-tip={s.brief}><i className={r === undefined ? '' : r === null ? 'n' : r ? 'y' : 'x'} aria-hidden="true">{r === undefined ? '' : r === null ? '–' : r ? '✓' : '✗'}</i><span>{s.title}</span><span className="sr">{r === undefined ? ', not tried' : r === null ? ', done, not scored' : r ? ', last call right' : ', last call wrong'}</span></button> })}</section>)}</div>
      <section className="hab"><h2>Habits these exercises practise</h2><div className="habg">{H.map(h => <div key={h.t}><b>{PLAN[h.t].title}</b><span>{h.met + h.miss ? `${h.met} of ${h.met + h.miss} times` : 'Not practised yet'}</span><span className="hb"><i style={{ width: `${h.met + h.miss ? (h.met / (h.met + h.miss)) * 100 : 0}%` }} /></span></div>)}</div><p className="muted">Want pressure? <button className="link" onClick={() => g.setMode('crisis')}>Crisis</button> gives no hints and no way back. <button className="link" onClick={() => { g.setMode('learning'); g.go('scenarios') }}>All scenarios</button> lets you set the level or write your own.</p></section></div></div>
}
/** Who is talking, and what they say. */
function Scene({ s }: { s: Scenario }) { const quiet = useGame().set.quiet, i = SCENARIOS.indexOf(s) + 3, t = SPOT[(i + 1) % 4]; return <div className={'scene ' + t + (quiet ? ' q' : '')}>{!quiet && <svg viewBox="0 0 150 170" aria-hidden="true"><path d="M0 128H150V170H0z" fill="#0002" /><g transform="translate(75,106) scale(4.1)"><Figure i={i} team={t} still busy={false} lead /></g></svg>}<div className="say"><small>{s.roles[0] ?? s.trigger}</small><p>{s.brief}</p></div></div> }
function Steps({ at }: { at: number }) { return <ol className="steps">{['Choose', 'Predict', 'See'].map((n, i) => <li key={n} className={i < at ? 'done' : i === at ? 'at' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? '✓' : i + 1}</i>{n}</li>)}</ol> }
function Exercise({ d }: { d: Drill }) {
  const g = useGame(), s = d.s, e = g.ep!, [more, setMore] = useState(false), short = three(s), opts = more ? s.options : short
  if (d.step === 'result') return <Result d={d} />
  return <div className="exer"><div className="exh"><button className="link" onClick={() => g.leaveDrill()}>All exercises</button><Steps at={d.step === 'choose' ? 0 : 1} /><span className="muted">{d.level === 'difficult' ? 'Harder version' : s.deadline}</span></div>
    <div className="exb"><div className="left"><h1>{s.title}</h1><Scene s={s} /><h2>What you know</h2><ul className="know2">{s.known.map(k => <li key={k}>{k}</li>)}{s.facts.filter(f => e.asked.includes(f.id)).map(f => <li key={f.id} className="new"><b>{f.who}:</b> {f.text}</li>)}</ul>
      {d.step === 'choose' && s.facts.some(f => !e.asked.includes(f.id)) && <><h2>Ask first</h2><div className="asks">{s.facts.filter(f => !e.asked.includes(f.id)).map(f => <button key={f.id} onClick={() => g.ask(f.id)}>{f.ask}<small>{f.who}</small></button>)}</div></>}</div>
      <section className="panel">{d.step === 'choose' ? <><h2>What will you do?</h2><div className="choices">{opts.map(o => <button key={o.id} className="choice" onClick={() => g.pick(o)}><b>{o.label}</b><span>{o.detail}</span>{o.authority !== 'You decide' && <small>{o.authority}</small>}</button>)}</div>{s.options.length > short.length && <button className="link" onClick={() => setMore(!more)}>{more ? 'Show three' : `Show ${s.options.length - short.length} more`}</button>}</>
        : <Predict d={d} />}</section></div></div>
}
function Predict({ d }: { d: Drill }) {
  const g = useGame(), a = d.ask!, set = (p: Partial<Drill>) => { Object.assign(d, p); g.bump() }
  return <><p className="ey">You chose “{d.opt!.label}”</p><h2>{a.q}</h2><p className="muted">Compared with changing nothing, in most of 20 versions of this situation.</p>
    <div className="pick3" role="group" aria-label="Your prediction">{a.a.map(([k, n]) => <button key={k} className="choice" aria-pressed={d.guess === k} onClick={() => set({ guess: k })}><b>{n}</b></button>)}</div><h3>How sure are you?</h3><div className="pick3" role="group" aria-label="How sure you are">{SURE.map((n, i) => <button key={n} className="choice" aria-pressed={d.sure === i} onClick={() => set({ sure: i as Sure })}><b>{n}</b></button>)}</div>
    <div className="run"><button className="go" disabled={d.guess === null || d.sure === null} onClick={() => g.commit()}>See what happens</button><button className="link" onClick={() => g.pick(null)}>Change my choice</button></div></>
}
/** Every option over the same twenty versions. */
function Options({ d }: { d: Drill }) {
  const k = d.ask!.key, S = summarise(d.rows as Row[][]), O = [{ id: 'wait', label: 'Change nothing' }, ...d.s.options.filter(o => o.id !== 'wait')], n = d.rows.length, foc = k === 'focalDays', st = O.map((_, i) => S.stats[i][k]), hi = Math.max(1e-9, ...st.map(x => x.p90 ?? 0)), met = O.map((_, i) => d.rows.filter(r => r[i].focalMet === 1).length), mine = d.opt!.id
  return <Chart title={foc ? 'Days until the work is ready' : LABEL[k].n} note={`Dot: the middle of ${n} versions. Bar: 8 in 10 versions.${LABEL[k].good < 0 ? ' Shorter is better.' : ' Longer is better.'}${foc ? ' A date that was moved in time counts as met.' : ''}`} head={['Choice', 'Middle', '8 in 10 versions', ...(foc ? ['Date met'] : [])]} right={[1, 2, 3]} rows={O.map((o, i) => [o.label, val(k, st[i].med), `${val(k, st[i].p10)} to ${val(k, st[i].p90)}`, ...(foc ? [`${met[i]} of ${n}`] : [])])}>
    <div className={'orows' + (foc ? ' foc' : '')}>{O.map((o, i) => <div key={o.id} className={'orow' + (o.id === mine ? ' mine' : '')} data-tip={`${o.label}: ${val(k, st[i].med)}, ${st[i].p10 === st[i].p90 ? 'nearly every time' : `usually ${val(k, st[i].p10)} to ${val(k, st[i].p90)}`}`} tabIndex={0}><span>{o.label}{o.id === mine && <small>Your choice</small>}</span><span className="otr">{st[i].med !== null && <><i style={{ left: `${(st[i].p10! / hi) * 96}%`, width: `${Math.max(.8, ((st[i].p90! - st[i].p10!) / hi) * 96)}%` }} /><u style={{ left: `${(st[i].med! / hi) * 96}%` }} /></>}</span><b>{val(k, st[i].med)}</b>{foc && <em>Date met {met[i]} of {n}</em>}</div>)}</div></Chart>
}
function Result({ d }: { d: Drill }) {
  const g = useGame(), s = d.s, c = d.call, D = g.debrief, J = D?.judge, ok = c && right(c), said = d.ask!.a.find(x => x[0] === d.guess)![1].toLowerCase(), was = c?.truth ? d.ask!.a.find(x => x[0] === c.truth)![1].toLowerCase() : '', next = recommend(g.calls, g.learn)
  return <div className="exer"><div className="exh"><button className="link" onClick={() => g.leaveDrill()}>All exercises</button><Steps at={2} /><span className="muted">{s.title}</span></div>
    <div className="exb res"><section className={'panel verd ' + (!c ? '' : ok === null ? 'n' : ok ? 'y' : 'x')} aria-live="polite">{!c ? <><p className="ey">Checking 20 versions</p><h1>{d.rows.length} of 20 done</h1></> : <><p className="ey">{ok === null ? 'Not scored' : ok ? '✓ Your call was right' : '✗ Your call was wrong'}</p><h1>{ok === null ? 'The work did not finish in time to tell.' : ok ? `You said “${said}”. It was.` : `You said “${said}”. It was “${was}”.`}</h1><p className="big">{explain(s, d.ask!, d.rows)}</p>{ok === false && d.sure === 2 && <p className="q">You were sure. What did you not know?</p>}</>}
      <div className="two2"><div><small>Your choice</small><b>{J?.judgement === 'sound' ? '✓ Good reasons' : '○ Something was missing'}</b><p>{J && (J.judgement === 'sound' ? 'You worked on the cause and asked for evidence.' : D!.missed[0] ? `${D!.missed[0]}.` : 'Ask one question before you decide.')}</p></div><div><small>The lesson</small><p className="les">{s.lesson}</p></div></div>
      <div className="todo"><small>Do this at work this week</small><p>{D?.actions[0]}</p></div>
      <div className="run"><button className="go" onClick={() => g.startDrill(next.id === s.id ? byId('thursday') : next)}>Next: {next.title}</button><button onClick={() => g.startDrill(s, d.level)}>Try another choice</button>{d.level !== 'difficult' && s.id !== 'thursday' && <button onClick={() => g.startDrill(s, 'difficult')}>Harder version</button>}</div></section>
      <section className="panel">{d.rows.length >= 10 ? <Options d={d} /> : <p className="muted">The comparison appears here.</p>}<details><summary>Full review</summary><EpisodePanel /></details></section></div></div>
}
