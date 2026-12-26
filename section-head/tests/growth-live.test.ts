import { describe, expect, test } from 'vitest'
import raw from '../src/content/results.json'
import { growth, midHalf, PATHS, type GrowData } from '../src/coach/grow'
import { callOf, HRUNS, HSEED, once, summary, type HardData } from '../src/coach/hard'
const R = raw as unknown as { hard: HardData; grow: GrowData }
describe('Stored results equal the live engine', () => {
  test('one answer in one situation for each hard call, all versions', () => { for (const [id, sid, a] of [['push', 'full', 'swap'], ['people', 'both', 'pause'], ['no', 'legal', 'date']]) { const c = callOf(id), s = c.situations.find(x => x.id === sid)!, L = (x: string) => Array.from({ length: HRUNS }, (_, i) => once(c, s, x, HSEED + i)); expect(summary(L(a), L(c.still), c.measure), id).toEqual(R.hard.cells[id][sid][a]) } })
  test('the first version of every way to grow a section', () => { for (const p of PATHS) expect(midHalf([growth(p.path, R.grow.seed)]), p.id).toEqual(R.grow.one[p.id]) })
  test('stopping early gives the same first half-years', () => { expect(growth(PATHS[5].path, R.grow.seed, [], 2)).toEqual(growth(PATHS[5].path, R.grow.seed).slice(0, 2)) })
})
