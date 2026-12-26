import { describe, expect, test } from 'vitest'
import ExcelJS from 'exceljs'
import raw from '../src/content/results.json'
import { middle, parts, play, TRUNS, TSEED, USUAL, type TrackData } from '../src/coach/track'
import { NOTICE } from '../src/reports/docs'
import { trackerXlsx } from '../src/reports/tracker'
const R = (raw as unknown as { track: TrackData }).track, line = ({ days: _, shot: __, ...x }: ReturnType<typeof play>) => x
describe('Following many projects, live', () => {
  test('stored results equal the live engine: today’s way and the three rules', () => { for (const w of ['mix', 'rule'] as const) expect(middle(Array.from({ length: TRUNS }, (_, i) => line(play(w, USUAL, TSEED + i)))), w).toEqual(R.sizes[34][w]) })
  test('if nobody keeps the list, the three rules lose much of their value', () => { const at = (log: number) => middle(Array.from({ length: 6 }, (_, i) => line(play('rule', { ...USUAL, log }, TSEED + i)))); const good = at(.9), poor = at(.2); expect(poor.blind!).toBeGreaterThan(good.blind! * 1.5); expect(poor.right!).toBeLessThan(good.right!) })
  test('you can never know more than is true: every number stays in its limits', () => { const r = play('meet', { n: 20, log: .5, say: .5 }, 3); expect(r.right).toBeGreaterThan(0); expect(r.right).toBeLessThanOrEqual(1); for (const d of r.days) { expect(d.right).toBeLessThanOrEqual(d.n); expect(d.seen).toBeLessThanOrEqual(d.stuck) } expect(r.you).toBeGreaterThan(0) })
  test('the short report leaves nothing out and counts every project once', () => { const { shot: S } = play('rule', USUAL, TSEED), P = parts(S), L = [...P.decide, ...P.stuck, ...P.quiet, ...P.moved].map(x => x.id); expect(new Set(L).size).toBe(L.length); expect(L.length + P.rest).toBe(S.truth.length); for (const x of S.truth) if (S.news[x.id]?.stuck) expect([...P.decide, ...P.stuck].map(y => y.id)).toContain(x.id) })
  test('the blank Excel list is blank, marked, and its status rules are in place', async () => {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await trackerXlsx()); const w = wb.getWorksheet('List')!; expect(wb.worksheets.map(s => s.name)).toEqual(['List', 'How to use it']); expect(w.getRow(4).getCell(1).value).toBe('Project'); for (const s of wb.worksheets) expect(s.headerFooter.oddFooter).toContain(NOTICE)
    for (let r = 5; r <= 104; r++) { for (const c of ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']) expect(w.getCell(c + r).value, c + r).toBeNull(); expect((w.getCell('B' + r).value as any).formula).toContain('STUCK') } expect(w.getCell('E5').dataValidation?.type).toBe('list'); expect(w.getCell('H5').dataValidation?.type).toBe('date')
  })
})
