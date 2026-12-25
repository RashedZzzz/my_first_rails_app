// Time = whole minutes since Monday 6 July 2026 00:00 (Asia/Dubai, no daylight saving).
// Play starts 26 weeks later so seeded history never needs negative time.
export const DAY = 1440
export const WEEK = 7 * DAY
export const EPOCH = Date.UTC(2026, 6, 6)
export const START = 26 * WEEK + 9 * 60 // Monday 4 January 2027, 09:00
export interface Cal { open: number; hours: number; holidays: number[]; workdays: number[] }
export const dayOf = (t: number) => Math.floor(t / DAY)
export const dowOf = (d: number) => ((d % 7) + 7) % 7 // 0 = Monday
export const isWork = (c: Cal, d: number) => c.workdays.includes(dowOf(d)) && !c.holidays.includes(d)
export const nextWorkday = (c: Cal, d: number) => { do d++; while (!isWork(c, d)); return d }
export const openAt = (c: Cal, d: number) => d * DAY + c.open
export const closeAt = (c: Cal, d: number) => d * DAY + c.open + c.hours * 60
/** First working minute at or after t. */
export function clampWork(c: Cal, t: number) {
  const d = dayOf(t)
  if (!isWork(c, d) || t >= closeAt(c, d)) return openAt(c, nextWorkday(c, d))
  return Math.max(t, openAt(c, d))
}
/** Add working minutes. A finish exactly at close stays at close. */
export function addWork(c: Cal, t: number, mins: number) {
  t = clampWork(c, t)
  while (mins > 0) {
    const left = closeAt(c, dayOf(t)) - t
    if (mins <= left) return t + mins
    mins -= left
    t = openAt(c, nextWorkday(c, dayOf(t)))
  }
  return t
}
export function addWorkdays(c: Cal, t: number, n: number) {
  t = clampWork(c, t)
  let d = dayOf(t); const m = t - d * DAY
  for (let i = 0; i < n; i++) d = nextWorkday(c, d)
  return d * DAY + m
}
export function workMinutes(c: Cal, a: number, b: number) {
  let s = 0
  for (let d = dayOf(a); d <= dayOf(b); d++) if (isWork(c, d)) s += Math.max(0, Math.min(b, closeAt(c, d)) - Math.max(a, openAt(c, d)))
  return s
}
const D = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const hhmm = (t: number) => String(Math.floor((t % DAY) / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0')
export function fmtDate(t: number) { const x = new Date(EPOCH + dayOf(t) * 864e5); return `${D[dowOf(dayOf(t))]} ${x.getUTCDate()} ${M[x.getUTCMonth()]} ${x.getUTCFullYear()}` }
export const fmt = (t: number) => `${fmtDate(t)}, ${hhmm(t)}`
export const fmtShort = (t: number) => { const x = new Date(EPOCH + dayOf(t) * 864e5); return `${D[dowOf(dayOf(t))]} ${x.getUTCDate()} ${M[x.getUTCMonth()]} ${hhmm(t)}` }
