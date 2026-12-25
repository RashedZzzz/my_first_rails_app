import 'fake-indexeddb/auto'
import ExcelJS from 'exceljs'
import { describe, expect, test } from 'vitest'
import { Sim } from '../src/engine/engine'
import { baseConfig, thursdayConfig } from '../src/engine/config'
import { DAY, START } from '../src/engine/calendar'
import { at0, chance, runPair, summarise } from '../src/engine/compare'
import { delSave, exportSaves, getSave, importSaves, listSaves, makeSave, migrate, putSave } from '../src/persistence/db'
import { buildDoc, DOCS, docText, NOTICE, type Ctx } from '../src/reports/docs'
import { deckPptx, safe, weeklyXlsx } from '../src/reports/files'
import { debriefOf, paths } from '../src/coach/episode'
import { aiDecide, AI_START } from '../src/coach/ai'
import { SCENARIOS } from '../src/content/scenarios'
const JSZip = (await import('jszip')).default
const sim = new Sim(baseConfig(), 5); sim.decide({ type: 'policy', patch: { owners: true }, label: 'Named owners' }); sim.runTo(START + 60 * DAY)
const V = [{ name: 'No change', decisions: [] }, { name: 'Named owners', decisions: at0({ type: 'policy', patch: { owners: true } }) }], rows = Array.from({ length: 4 }, (_, i) => runPair({ cfg: baseConfig(), seed: 1, days: 40, n: 4, variants: V }, i))
const cx: Ctx = { sim, reveal: false, name: 'Test run', exp: { names: V.map(v => v.name), S: summarise(rows), n: 4, seed: 1, days: 40 } }
const save = () => makeSave({ id: 'x1', name: 'A', kind: 'sandbox', cfg: sim.cfg, seed: 5, decisions: sim.decisions, t: sim.s.t })
describe('Saves', () => {
  test('a reloaded save replays to the same state', async () => { await putSave(save()); const s = (await getSave('x1'))!; expect(JSON.stringify(new Sim(s.cfg, s.seed, s.decisions).runTo(s.t).s.log)).toBe(JSON.stringify(sim.s.log)); expect((await listSaves()).length).toBe(1); await delSave('x1'); expect(await getSave('x1')).toBeUndefined() })
  test('backup and restore round trip', () => { const r = importSaves(exportSaves([save()])); expect(r.error).toBeUndefined(); expect(r.saves[0].decisions).toEqual(JSON.parse(JSON.stringify(sim.decisions))) })
  test('older saves receive new settings', () => { const o: any = save(); o.cfg = JSON.parse(JSON.stringify(o.cfg)); delete o.cfg.policy.precheck; delete o.cfg.pullDays; const m = migrate(o); expect(m.cfg.policy.precheck).toBe(false); expect(m.cfg.pullDays).toBe(30) })
  test('foreign, damaged and unsafe files are refused', () => { const s: any = save(); for (const t of ['hello', '[]', '{"employees":[]}', exportSaves([{ ...s, t: 5 }]), exportSaves([{ ...s, decisions: [{ t: START, a: { type: 'eval' } as any }] }]), exportSaves([{ ...s, cfg: { ...s.cfg, isrpReturn: 7 } }])]) { const r = importSaves(t); expect(r.error).toBeTruthy(); expect(r.saves).toEqual([]) } })
})
describe('Documents', () => {
  test.each(DOCS.map(d => [d.name, d.id]))('%s has a summary first and the fictional notice', (_, id) => { const d = buildDoc(id, cx); expect((d.blocks[0] as any).h).toBe('Executive summary'); const t = docText(d); expect(t).toContain(NOTICE); expect(t).not.toMatch(/undefined|NaN|\[object/) })
  test('exports hide what the player does not know', () => { const s = new Sim(thursdayConfig(), 1), c = { sim: s, reveal: false, name: 'T' }; for (const d of DOCS) expect(docText(buildDoc(d.id, c)), d.id).not.toMatch(/data-access|Waiting since Fri 1 Jan/i) })
})
describe('Files reopen', () => {
  test('Excel: 11 sheets, filters, frozen headers, safe formulas, totals agree', async () => {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await weeklyXlsx(cx) as any); expect(wb.worksheets.length).toBe(11); expect(wb.worksheets.map(w => w.name)).toEqual(expect.arrayContaining(['Overview', 'Demand log', 'Project tracker', 'Blockers', 'Approvals', 'Scope changes', 'Resource allocation', 'After-hours work', 'Risk register', 'Decisions', 'Assumptions']))
    for (const w of wb.worksheets) { expect(w.getCell('A1').value, w.name).toBe(NOTICE); expect(w.autoFilter, w.name).toBeTruthy(); expect((w.views[0] as any).ySplit).toBe(3) }
    const o = wb.getWorksheet('Overview')!, v = (r: number) => (o.getCell('B' + r).value as any).result ?? 0; expect(v(4)).toBe(v(5) + v(6) + v(7) + v(8)); const R = wb.getWorksheet('Resource allocation')!; expect((R.getCell('O34').value as any).formula).toBe('SUM(O4:O33)'); expect(Math.abs((R.getCell('O34').value as any).result - sim.s.people.reduce((a, p) => a + Object.values(p.led).reduce((x, y) => x + y, 0), 0) / 60)).toBeLessThan(.01)
    wb.eachSheet(w => w.eachRow(r => r.eachCell(c => { const f = (c.value as any)?.formula; if (f) expect(f).toMatch(/^(SUM|IF|COUNTIF|COUNTA|')/); if (typeof c.value === 'string') expect(c.value).not.toMatch(/^[=+@]/) })))
  })
  test('text that looks like a formula is made harmless', () => { for (const t of ['=1+1', '+cmd', '-2', '@x']) expect(safe(t)[0]).toBe('’'); expect(safe('ok')).toBe('ok') })
  test('PowerPoint: eight slides with the notice, seed and assumptions', async () => { const z = await JSZip.loadAsync(await deckPptx(cx, 'arraybuffer')), S = Object.keys(z.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)); expect(S.length).toBe(8); const last = await z.file('ppt/slides/slide8.xml')!.async('string'); expect(last).toContain('Seed 5'); const all = (await Promise.all(Object.keys(z.files).filter(f => /slide(Layout|Master)s?\/.*xml$|slides\/slide/.test(f)).map(f => z.file(f)?.async('string') ?? ''))).join(''); expect(all).toContain('Fictional simulation'); expect(all).not.toMatch(/undefined|NaN/) })
})
test('report, workbook and slides show the same counts as the run', async () => {
  const all = sim.s.order.map(i => sim.s.cases[i]).filter(c => c.type !== 'support'), v = all.filter(c => c.verifiedAt).length, open = all.filter(c => !c.verifiedAt && !['cancelled', 'rejected'].includes(c.status)).length
  const t = docText(buildDoc('weekly', cx)); expect(t).toContain(`${v} verified, ${open} open`)
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await weeklyXlsx(cx) as any); expect(((wb.getWorksheet('Overview')!.getCell('B5').value as any).result ?? 0)).toBe(v)
  const z = await JSZip.loadAsync(await deckPptx(cx, 'arraybuffer')), x = await z.file('ppt/slides/slide1.xml')!.async('string'); expect(x).toContain(`${v} verified, ${open} open`)
})
test('chance of a target counts runs, respects direction and reports gaps', () => {
  const R = (a: number | null, u: number | null) => [{ attain: a, urgentH: u } as any]
  expect(chance([R(.5, 4), R(.6, 8), R(null, null)], 'attain', .6)).toEqual([{ hit: 1, n: 2, missing: 1 }]); expect(chance([R(.5, 4), R(.6, 8), R(.7, null)], 'urgentH', 4)).toEqual([{ hit: 1, n: 2, missing: 1 }])
})
describe('Debrief and AI decision', () => {
  test('Thursday: status misses, checking the dependency meets', () => { const s = SCENARIOS[0], P = paths(thursdayConfig(), 1, [], START, s, 'THU'), by = (i: string) => P.find(p => p.id === i)!; expect(by('status').met).toBe(false); expect(by('verify').met).toBe(true); expect(by('dev').met).toBe(false); const v = s.options.find(o => o.id === 'verify')!, d = debriefOf(by('verify').sim, s, [v], ['history'], [], START, P); expect(d.judge.judgement).toBe('sound'); expect(d.actions.length).toBe(3); const w = debriefOf(by('status').sim, s, [s.options[0]], [], [], START, P); expect(w.judge.judgement).toBe('risky'); expect(w.actions.join()).not.toContain('latest status') })
  test('AI: arithmetic and stop rules', () => { const r = aiDecide(AI_START); expect(r.need).toBe(10); expect(r.per).toBeCloseTo((400 * .4 + 10 * 150) / 360); expect(r.decision).toBe('CONTROL'); expect(aiDecide({ ...AI_START, dataCleared: false }).decision).toBe('NO-GO'); expect(aiDecide({ ...AI_START, success: 0 }).per).toBeNull(); expect(aiDecide({ ...AI_START, success: .97, harm: 'low', evalN: 500 }).decision).toBe('GO') })
})
