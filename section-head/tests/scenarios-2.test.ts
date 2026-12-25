import { expect, test } from 'vitest'
import { Sim } from '../src/engine/engine'
import { DAY, START } from '../src/engine/calendar'
import { buildConfig, SCENARIOS } from '../src/content/scenarios'
// Split in three so the files run side by side.
test.each(SCENARIOS.filter((_, i) => i % 3 === 1).map(s => [s.title, s] as const))('%s runs with every choice, twice the same, and has one focal issue', (_, s) => {
  for (const lv of ['easy', 'standard', 'difficult'] as const) { const cfg = buildConfig(s, lv); for (const o of lv === 'standard' ? [...s.options, s.recovery] : s.options.slice(0, 1)) { const go = () => { const x = new Sim(cfg, 11, [], false); o.actions.forEach(a => x.decide(a)); return x.runTo(START + Math.min(s.days, 60) * DAY) }, a = go(); if (lv === 'standard') { expect(JSON.stringify(go().s.log)).toBe(JSON.stringify(a.s.log)); expect(a.s.log.filter(e => e.kind === 'trigger').length).toBeLessThanOrEqual(1) } if (cfg.focal) expect(a.s.cases[cfg.focal], s.id).toBeTruthy(); for (const x of o.actions) if ('caseId' in x && x.caseId) expect(a.s.cases[x.caseId], `${s.id}/${o.id}/${x.caseId}`).toBeTruthy() } }
})
