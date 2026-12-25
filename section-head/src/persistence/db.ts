import { validateConfig, baseConfig, basePolicy } from '../engine/config'
import { START, DAY } from '../engine/calendar'
import { DATA_VERSION, ENGINE_VERSION, type Config, type Timed } from '../engine/types'
export interface Save { id: string; name: string; kind: 'sandbox' | 'career' | 'branch' | 'experiment' | 'current'; parent?: string; effective?: number; cfg: Config; seed: number; decisions: Timed[]; t: number; engine: string; data: number; savedAt: string; extra?: any }
const DB = 'section-head-game', STORE = 'saves'
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); return new Promise((ok, no) => { const r = f(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => { ok(r.result); db.close() }; r.onerror = () => { no(r.error); db.close() } }) }
export const putSave = (s: Save) => tx('readwrite', o => o.put(JSON.parse(JSON.stringify(s))))
export const getSave = (id: string) => tx<Save | undefined>('readonly', o => o.get(id))
export const listSaves = () => tx<Save[]>('readonly', o => o.getAll()).then(a => a.sort((x, y) => (x.savedAt < y.savedAt ? 1 : -1)))
export const delSave = (id: string) => tx('readwrite', o => o.delete(id))
export const makeSave = (o: Omit<Save, 'engine' | 'data' | 'savedAt'>): Save => ({ ...o, engine: ENGINE_VERSION, data: DATA_VERSION, savedAt: new Date().toISOString() })
/** Older saves get any new settings with their default values. */
export function migrate(s: any): Save { const b = baseConfig(); return { ...s, data: DATA_VERSION, cfg: { ...b, ...s.cfg, cal: { ...b.cal, ...s.cfg?.cal }, rates: { ...b.rates, ...s.cfg?.rates }, policy: { ...basePolicy(), ...s.cfg?.policy } } } }
const TYPES = 'policy leave move inject scope priority renegotiate hold xtrain replace onboard unblock gate incident hours inquire assign status warn escalate addDev promise talk request org extra note'.split(' ')
export const MARK = 'section-head-fictional-save'
export const exportSaves = (saves: Save[]) => JSON.stringify({ mark: MARK, notice: 'Fictional simulation • Training only.', data: DATA_VERSION, saves }, null, 1)
/** Accepts only this game's own fictional saves. Anything else is refused. */
export function importSaves(text: string): { saves: Save[]; error?: string } {
  const bad = (error: string) => ({ saves: [], error }); if (text.length > 20e6) return bad('This file is too large.'); let j: any; try { j = JSON.parse(text) } catch { return bad('This is not a game backup file.') }
  if (j?.mark !== MARK || !Array.isArray(j.saves)) return bad('This is not a Section Head backup. Work files cannot be imported.'); if (j.data > DATA_VERSION) return bad('This backup is from a newer version of the game.'); if (j.saves.length > 200) return bad('This backup has too many saves.')
  const out: Save[] = []; for (const x of j.saves) { if (typeof x?.id !== 'string' || typeof x.name !== 'string' || x.name.length > 200 || !Number.isInteger(x.seed) || !Array.isArray(x.decisions) || !x.cfg) return bad('A save in this file is damaged.'); if (!(x.t >= START && x.t <= START + 1100 * DAY)) return bad(`“${x.name}” has an invalid clock.`); if (x.decisions.length > 5000 || x.decisions.some((d: any) => !Number.isFinite(d?.t) || !TYPES.includes(d?.a?.type))) return bad(`“${x.name}” contains an unknown action.`); const m = migrate(x), e = validateConfig(m.cfg); if (e.length) return bad(`“${x.name}”: ${e[0]}.`); out.push(m) } return { saves: out }
}
