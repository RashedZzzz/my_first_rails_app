import { describe, expect, test } from 'vitest'
import raw from '../src/content/outcomes.json'
import { problem, PROBLEMS, USUAL } from '../src/content/problems'
import { cells, HALF, look, make, midFacts, thin, worldOf, yearSpec, type Outcomes } from '../src/coach/strategy'
import { runOne, runPair } from '../src/engine/compare'
const O = raw as unknown as Outcomes, ALL = PROBLEMS.flatMap(P => P.causes.map(c => ({ P, c })))
describe('Strategy: the stored results equal the live engine', () => {
  test('one move under one reason, all sixteen versions', () => { const c = problem('pile').causes[1], rows = Array.from({ length: O.n }, (_, i) => ['none', 'bundle'].map(m => runOne(worldOf(c), O.seed + i, HALF, { name: m, decisions: m === 'none' ? [] : make([m]) }))), C = cells(rows, ['none', 'bundle']); expect(C.bundle).toEqual(O.causes.narrow.v.bundle); expect(C.none).toEqual(O.causes.narrow.v.none) })
  test('one full year for every reason', () => { for (const { c } of ALL) { const sp = yearSpec(c); sp.variants = sp.variants.slice(0, 1); expect(runPair(sp, 3).map(thin)[0], c.id).toEqual(O.causes[c.id].year[3][0]) } })
  test('the evidence for a well-run section', () => { expect(midFacts(Array.from({ length: O.n }, (_, i) => look({ cfg: USUAL }, O.seed + i)))).toEqual(O.usual) })
})
