import { useEffect, useState } from 'react'
import { PORTFOLIOS } from '../engine/config'
import type { Sim } from '../engine/engine'
import type { Pid } from '../engine/types'
import { health, headline, NOTHING, nums, quarterReview, WEEKS, weekOf, WORD, type Choice, type Health, type Level, type Nums } from '../coach/turns'
import { TAGS } from '../content/scenarios'
import { Desk, Figure, look, Symbol } from './Floor'
import { summarise, type Row } from '../engine/compare'
import { move } from '../coach/dials'
import { luck } from './lab'
import { Chart, Modal, Tbl } from './bits'
import { useGame, type ViewId } from './store'
const ICON: Record<Level, string> = { ok: '✓', watch: '◷', help: '!' }
export const Sign = ({ level, word }: { level: Level; word?: string }) => <span className={'sign ' + level}><i aria-hidden="true">{ICON[level]}</i>{word ?? WORD[level]}</span>
const TINT: Record<Pid, [string, string, string]> = { wave: ['#d3ece7', '#b9dfd8', '#a5cfc7'], bridge: ['#f4dcc9', '#ebcab0', '#dcb596'], horizon: ['#dcdcf1', '#cac9e8', '#b5b4da'], workshop: ['#f0e6bd', '#e6d89e', '#d4c37f'] }
/** One team's room. The people, the desks in use and the cards on the board are the real state. */
function Room({ sim, h, still }: { sim: Sim; h: Health; still: boolean }) {
  const [wall, wall2, floor] = TINT[h.pid], P = PORTFOLIOS[h.pid], T = sim.s.people.filter(p => p.team === h.pid && p.role !== 'lead'), sub = T.find(p => p.role === 'sub'), D = T.filter(p => p.role === 'dev' && look(sim, p) !== 'leave').slice(0, 8), spots = [[176, 74], [258, 74], [340, 74], [44, 134], [128, 134], [212, 134], [296, 134], [372, 134]], lv = (i: number): Level => h.items[i]?.level ?? 'ok', cards = Math.min(10, h.active)
  return <svg className="room" viewBox="0 -100 412 284" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M0-100H412V104H0z" fill={wall} /><path d="M202-100H412V104H300z" fill={wall2} opacity=".55" /><path d="M0 100H412V184H0z" fill={floor} /><path d="M0 100H412v5H0z" fill="#0000001c" /><path d="M53-100L250 104H300L103-100z" fill="#fff" opacity=".22" />{[22, 118, 214, 310].map(x => <g key={x}><path d={`M${x}-88h80v52h-80z`} fill="#fffaf0" opacity=".55" /><path d={`M${x + 40}-88v52M${x}-36h80`} stroke={P.color} strokeWidth="3" opacity=".45" /></g>)}
    <g transform="translate(352,46)" opacity=".5"><Symbol p={h.pid} s={86} c={P.color} /></g>
    <g><path d="M19 15h116v66H19z" fill="#0000001f" /><rect x="14" y="10" width="118" height="66" rx="4" fill="#fffaf0" stroke={P.color} strokeWidth="2.5" />{Array.from({ length: cards }, (_, i) => { const l = lv(i), x = 22 + (i % 5) * 21.4, y = 18 + Math.floor(i / 5) * 27; return <g key={i}><rect x={x} y={y} width="17" height="21" rx="2" fill={l === 'help' ? '#c4513a' : l === 'watch' ? '#e9b44c' : '#e9dfc8'} /><text x={x + 8.5} y={y + 15} textAnchor="middle" fontSize="12" fontWeight="800" fill={l === 'help' ? '#fff' : '#2b2a26'}>{l === 'ok' ? '' : ICON[l]}</text></g> })}</g>
    {sub && <g transform="translate(24,96) scale(1.5)"><Figure i={sim.s.people.indexOf(sub)} team={sub.home} still={still} busy={false} lead /></g>}
    {D.map((p, i) => { const [x, y] = spots[i]; return <g key={p.id} transform={`translate(${x},${y}) scale(1.28)`}><Figure i={sim.s.people.indexOf(p)} team={p.home} still={still} busy={p.assigned.length > 0} /><Desk on={p.assigned.length > 0} /></g> })}
  </svg>
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
export function Three({ n, was }: { n: Nums; was?: Nums }) {
  const d = (a: number, b: number | undefined) => b === undefined || a === b ? null : <em>{a > b ? '+' : '−'}{Math.abs(a - b)} this week</em>
  return <dl className="three"><div data-tip="Every date that fell due so far, met or not. Unfinished work counts."><dt>Dates met</dt><dd>{n.due ? <>{n.met}<small> of {n.due}</small></> : <span className="nil">None due yet</span>}{d(n.met, was?.met)}</dd></div><div data-tip="Open projects past their date, or waiting for an answer no one has picked up."><dt>Late or stuck</dt><dd>{n.stuck}<small> of {plural(n.open, 'project')}</small>{d(n.stuck, was?.stuck)}</dd></div><div data-tip="Share of paid time used so far. The rest was spent waiting for work or for answers. Higher is not always better."><dt>Team time in use</dt><dd>{n.load === null ? <span className="nil">Starts this week</span> : <>{Math.round(n.load * 100)}<small>%</small></>}</dd></div></dl>
}
export function Home() {
  const g = useGame(), sim = g.runs.sandbox.sim, q = g.q, w = weekOf(sim), reveal = g.truth, H = health(sim, reveal), n = nums(sim, reveal), [why, setWhy] = useState<Pid | null>(null), at = (w - 1) % WEEKS, qn = Math.floor((w - 1) / WEEKS) + 1, last = q.played.at(-1)
  if (q.step === 'review') return <QuarterEnd />
  const shown = q.step === 'after' && last ? (last.week - 1) % WEEKS + 1 : at + 1, qs = q.step === 'after' && last ? Math.floor((last.week - 1) / WEEKS) + 1 : qn
  return <div className="home"><header className="hero"><div className="hin"><div className="hl"><p className="ey">Quarter {qs}, week {shown} of {WEEKS}<span className="weeks" aria-hidden="true">{Array.from({ length: WEEKS }, (_, i) => <i key={i} className={i < shown - (q.step === 'after' ? 0 : 1) ? 'on' : i === shown - 1 ? 'at' : ''} />)}</span></p><h1>{headline(H)}</h1></div><Three n={n} was={q.step === 'after' ? last?.before : undefined} /></div></header>
    <div className="deck"><div className="rooms">{H.map(h => { const asked = g.q.asked[h.pid]?.week === w ? g.q.asked[h.pid] : undefined, P = PORTFOLIOS[h.pid]; return <button key={h.pid} className={'team ' + h.level} onClick={() => setWhy(h.pid)} aria-label={`${P.name}: ${h.word}. ${h.line}. Open for the reason`}>{!g.set.quiet && <span className="rw"><Room sim={sim} h={h} still={g.set.still} /></span>}<span className="tl"><span className="tn"><b>{P.name}</b><Sign level={h.level} /></span><span className="tw2">{h.line}{asked && !h.items.length ? ', and you checked' : ''}<u>Why?</u></span></span>{g.set.quiet && <span className="ql"><span>{plural(h.active, 'open project')}, {plural(h.people, 'developer')}</span>{h.items.slice(0, 3).map(i => <span key={i.caseId}>{ICON[i.level]} {i.title}</span>)}</span>}</button> })}</div>
      {q.step === 'after' && last ? <After /> : <Decide />}</div>
    {g.set.tour && <Welcome />}{why && <Why h={H.find(h => h.pid === why)!} close={() => setWhy(null)} />}</div>
}
function Decide() {
  const g = useGame(), t = g.q.turn, [on, setOn] = useState<string | null>(null), pick: Choice | undefined = t?.choices.find(c => c.id === on)
  useEffect(() => setOn(null), [t?.id])
  if (!t) return <section className="panel" aria-label="Your decision" />
  return <section className="panel" aria-label="Your decision this week"><p className="ey">Your decision this week</p><h2>{t.title}</h2><p className="br">{t.brief}</p>
    <div className="choices" role="group" aria-label="Choices">{t.choices.map(c => <button key={c.id} className="choice" aria-pressed={on === c.id} onClick={() => setOn(on === c.id ? null : c.id)}><b>{c.label}</b><span>{c.line}</span><small>{c.cost}</small></button>)}</div>
    <div className="run"><button className="go" disabled={!pick} onClick={() => pick && g.playWeek(pick)}>{pick ? 'Run the week' : 'Pick one to run the week'}</button><button className="link" onClick={() => g.playWeek(NOTHING)}>Change nothing</button></div></section>
}
function After() {
  const g = useGame(), p = g.q.played.at(-1)!, end = (weekOf(g.runs.sandbox.sim) - 1) % WEEKS === 0
  return <section className="panel after" aria-label="What happened" aria-live="polite"><p className="ey">Week {(p.week - 1) % WEEKS + 1} is done</p><h2>You chose “{p.choice}”</h2><ul className="lines">{p.lines.map(l => <li key={l.text} className={l.good === null ? '' : l.good ? 'g' : 'b'}><i aria-hidden="true">{l.good === null ? '·' : l.good ? '✓' : '!'}</i>{l.text}</li>)}</ul>
    <div className="run"><button className="go" onClick={() => g.nextWeek()}>{end ? 'See your quarter' : 'Next week'}</button><button className="link" onClick={() => g.takeBack()}>Take it back</button></div></section>
}
function Why({ h, close }: { h: Health; close: () => void }) {
  const g = useGame(), P = PORTFOLIOS[h.pid], asked = g.q.asked[h.pid]?.week === weekOf(g.runs.sandbox.sim) ? g.q.asked[h.pid] : undefined, can = g.q.step === 'decide'
  return <Modal title={`${P.name}: ${h.word.toLowerCase()}`} onClose={close}><p className="big">{plural(h.active, 'open project')}, {plural(h.people, 'developer')}, {h.free ? `${h.free} without assigned work today` : 'everyone has work today'}.</p>
    {asked && <p className={'found2 ' + (asked.found ? 'help' : 'ok')} role="status"><b>{asked.found ? 'You found something.' : 'You asked the lead.'}</b> {asked.text}</p>}
    {h.items.length ? <ul className="items">{h.items.slice(0, 4).map(i => <li key={i.caseId}><Sign level={i.level} word={i.kind === 'answer' ? 'Stuck' : i.kind === 'late' ? 'Late' : 'May slip'} /><div><b>{i.title}</b><p>{i.why}</p><p className="q">Ask: {i.ask}</p></div></li>)}</ul> : <p>No one has reported a problem. {asked ? '' : 'That is not the same as no problem. Work sent back by a reviewer can sit unseen for days.'}</p>}{h.items.length > 4 && <p className="muted">And {h.items.length - 4} more.</p>}
    <div className="btns">{can && !asked && <button className="pri" onClick={() => g.askTeam(h.pid)}>Ask the lead what is waiting</button>}<button onClick={() => { close(); g.sel = { k: 'team', id: h.pid }; g.drawer = true; g.go('floor') }}>See the team on the floor</button></div></Modal>
}
function Welcome() {
  const g = useGame(), S = [['You run this section', 'Four teams, thirty people. Green means no problem was reported. Select a team to ask why.'], ['One decision a week', 'Read it, pick one of three, run the week. Twelve weeks make a quarter.'], ['What is on your mind?', 'Start there. Everything stays in the menu.']], MIND: [string, ViewId][] = [['I cannot see where my projects are', 'track'], ['My section is new, or still growing', 'grow'], ['I have a hard decision to make', 'strategy']], [i, set] = useState(0), end = () => { g.set.tour = false; g.keep() }
  return <div className={'tour hp' + i} role="dialog" aria-label="Short tour"><small>{i + 1} of {S.length}</small><b>{S[i][0]}</b><p>{S[i][1]}</p>{i === 2 && <div className="mind">{MIND.map(([t, v]) => <button key={v} onClick={() => { end(); g.nav(v) }}>{t}</button>)}</div>}<div className="btns"><button className="pri" onClick={() => i < S.length - 1 ? set(i + 1) : end()}>{i < S.length - 1 ? 'Next' : 'Just run the section'}</button>{i < 2 && <button className="link" onClick={end}>Skip the tour</button>}</div></div>
}
const pct = (a: number, b: number) => Math.round((a / Math.max(1, b)) * 100)
function QuarterEnd() {
  const g = useGame(), sim = g.runs.sandbox.sim, L = g.q.played.slice(-WEEKS), [R] = useState(() => quarterReview(sim, L)), [X, setX] = useState<{ rows: Row[][]; done: boolean } | null>(null), [any, setAny] = useState(true), m = R.mine, o = R.none, wait = m.waitShare
  useEffect(() => { const x = luck(sim, (rows, done) => setX({ rows, done }), t => g.say('The replay could not run: ' + t)); setAny(x.any); if (!x.any) x.off(); return x.off }, [])
  const S = X?.done ? summarise(X.rows) : null, mv = S ? move(S, 1, 'attain') : null, A = S?.stats.map(x => x.attain), p = (v: number | null | undefined) => Math.round((v ?? 0) * 100), a = pct(m.metRevised, m.due), b = pct(o.metRevised, o.due)
  const cmp: [string, string, string, number][] = [['Dates met', `${m.metRevised} of ${m.due}`, `${o.metRevised} of ${o.due}`, a - b], ['Delivered', String(m.verified), String(o.verified), m.verified - o.verified], ['Late now', String(m.overdue), String(o.overdue), o.overdue - m.overdue]]
  const head = !any ? 'You fixed problems one by one. You set no lasting rules.' : !S ? 'The quarter is over. Testing your rules…' : mv === 'better' ? `Your rules work: ${p(A![1].med)}% of dates met, not ${p(A![0].med)}%.` : mv === 'worse' ? `Your rules cost you: ${p(A![1].med)}% of dates met, not ${p(A![0].med)}%.` : 'Your rules made no clear difference to dates.'
  return <div className="home"><header className="hero fin"><div className="hin"><div className="hl"><p className="ey">Quarter {Math.floor((weekOf(sim) - 2) / WEEKS) + 1} is over</p><h1>{head}</h1><p className="hs">{any ? 'Tested over 24 other quarters, because one quarter is mostly luck.' : 'A fix helps one project. A rule helps every project after it.'}</p></div></div></header>
    <div className="deck fin"><section className="panel"><h2>This quarter, with and without you</h2><p className="muted">Same requests, same surprises. One run each, so treat small gaps as luck.</p>
      <div className="vs">{cmp.map(([n, x, y, d]) => <div key={n}><span>{n}</span><b>{x}</b><small>{d > 0 ? '▲ better than ' : d < 0 ? '▼ worse than ' : '= about the same as '}{y} with no decisions</small></div>)}</div>{R.moved > 0 && <p>You moved {plural(R.moved, 'date')}. A moved date counts as met if the new one was kept.</p>}
      {any && (S && A ? <Chart title="Was it luck? Your rules over 24 other quarters" note="Dot: the middle quarter for dates met. Bar: 8 in 10 quarters." head={['Rules', 'Dates met', '8 in 10 quarters', 'Deliveries']} right={[1, 2, 3]} rows={['Standard rules', 'Your rules'].map((n, i) => [n, p(A[i].med) + '%', `${p(A[i].p10)}% to ${p(A[i].p90)}%`, String(Math.round(S.stats[i].verified.med ?? 0))])}><div className="orows">{['Standard rules', 'Your rules'].map((n, i) => <div key={n} className={'orow' + (i ? ' mine' : '')} tabIndex={0} data-tip={`${n}: ${p(A[i].med)}%, usually ${p(A[i].p10)}% to ${p(A[i].p90)}%`}><span>{n}</span><span className="otr"><i style={{ left: `${p(A[i].p10) * .96}%`, width: `${Math.max(.8, (p(A[i].p90) - p(A[i].p10)) * .96)}%` }} /><u style={{ left: `${p(A[i].med) * .96}%` }} /></span><b>{p(A[i].med)}%</b></div>)}</div></Chart> : <p role="status">Replaying your rules over other quarters… {X?.rows.length ?? 0} of 24</p>)}
      {S && any && <p className="muted">Deliveries: {Math.round(S.stats[1].verified.med ?? 0)} with your rules, {Math.round(S.stats[0].verified.med ?? 0)} with the standard ones.{(sim.s.policy.margin ?? 0) > 0 && ' You promise later dates, so more are kept. The work itself is not faster.'}</p>}
      <h2>What held you back</h2><p className="big">{wait !== null && wait > .3 ? `Finished projects spent ${Math.round(wait * 100)}% of their life waiting for someone else’s approval. More effort from your team would not have changed that part.` : 'Most of the time went on the work itself, not on waiting for approvals.'}</p>
      <div className="run"><button className="go" onClick={() => g.go('control')}>Find what matters most</button><button onClick={() => { g.q.step = 'decide'; g.nextWeek() }}>Play the next quarter</button><button onClick={() => g.newQuarter()}>Start a different quarter</button></div></section>
      <section className="panel"><h2>Your {L.length === WEEKS ? 'twelve' : L.length} decisions</h2><Tbl head={['Week', 'Situation', 'You chose']} rows={L.map(q => [(q.week - 1) % WEEKS + 1, q.title, q.choice])} />{R.tags.length > 0 && <><h2>Habits you practised</h2><ul className="habits">{R.tags.map(([t, c]) => <li key={t}><b>{c}×</b> {TAGS[t]}</li>)}</ul></>}</section></div></div>
}
