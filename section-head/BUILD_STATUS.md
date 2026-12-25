# Build status

Version 2.1.0. Engine 1.2.0. Last full check: 25 December 2026.
159 of 159 engine and content tests passed (`npm test`, 16 s). 31 of 31 browser checks passed (`npm run e2e`, 74 s).

## What version 2.1 added

| New | What it does | Evidence |
|---|---|---|
| Strategy tab | Five common problems, three different reasons for each. Ask two questions, name the reason, pick up to three moves, predict, live four quarters, learn | browser "Strategy: find the reason, decide, predict, live a year, learn" |
| Same move, different reason | Every move under every reason, on six measures. 195 results, each from 16 matched versions | `tests/strategy.test.ts`: "for each reason the fitting plan clearly helps… and the tempting move does not" |
| What good looks like | How to spot each reason, the practice that fits, steps, first action, trap, price | browser "Strategy: all fifteen reasons read well, and the answers open without playing" |
| Take it to work | Five questions on one page for a real decision. Kept in the browser only, copied or printed with the notice | browser "Strategy: a page for a real decision stays here, copies and prints" |
| Four new engine settings | Turn away low-value requests, share a release slot, stop reports, slots per window. Off by default, so older runs replay unchanged | "the new rules are off unless chosen, and an urgent request is never turned away", "thirty people, and every approval stays, with all the new rules on at once" |

The results in `src/content/outcomes.json` are worked out in advance by `npm run outcomes` (about 2 minutes) so the comparison opens at once. Tests in `tests/strategy-live.test.ts` replay a sample and fail if the engine has changed. The player's own year always runs live.

## What version 2 added

| New | What it does | Evidence |
|---|---|---|
| Home | The section one week at a time: four teams, three numbers, one decision | browser "A week: pick, run, read, take it back, reload", "Asking a lead can bring out a hidden return, once a week" |
| Quarter review | Your quarter against the same quarter with no decisions, then your rules over 24 other quarters | browser "A quarter ends in a review that separates luck from rules" |
| Train | All 32 scenarios as choose, predict, see. Predictions are locked before the answer is shown and scored over 20 matched versions | browser "Exercise: choose, predict, see, keep the record", "All 32 exercises give an answer that can be checked" |
| Control room | Nine dials with live results, a ranking of what matters, saved worlds, one surprise at a time | browser "Control room: dials, luck band, ranking, surprise, worlds" |
| One shared section | Numbers and rules set anywhere now reach Home, the control room and Experiments. Version 1 experiments ignored them | browser "One world: a setting reaches the home screen and the experiments" |
| Safety margin on dates | New rule in the engine. The default is none, so older runs replay unchanged | `tests/play.test.ts` |

The old left menu is now a few tabs and **More**. No screen was removed.

## Acceptance table

Test names are quoted from `tests/` (engine and content) and `e2e/smoke.mjs` (browser).

| Requirement | Result | Evidence |
|---|---|---|
| Same seed and choices give the same history, also after reload | Pass | "replay gives an identical event log", "a reloaded save replays to the same state", browser "Save, reload and branch keep the same history" |
| Baseline policy gives zero difference; branches never change the baseline | Pass | "policy equal to baseline gives zero difference", "a branch never changes its baseline", browser "Baseline cannot be edited" |
| Challenge decisions cannot be undone before the debrief | Pass | browser "Crisis: no hints, undo, rewind or leaving…" |
| Thursday: both completion times, causal delay, no early development, demo is not a release | Pass | "immediate clarification: access Tue 14:00, ready Thu 10:00", "one working day delay: ready Fri 10:00, date missed", "causal trace links the delay back to Friday’s comment", "count is 8 of 10 and never premature, never a release" |
| Late D2D entry is one request; three jobs are not three people; time reconciles | Pass | "a message later entered in D2D is one request", "three assignments do not create three times the capacity", "home plus other work reconciles to productive hours", "time categories are disjoint and add up; nothing negative", "time never runs backwards" |
| Meeting arithmetic; reports survive a removed meeting; no built-in benefit | Pass | "daily 30 min × 30 people × 5 days = 75 staff-hours; 25 min × 4 = 100 staff-minutes", "removing an optional meeting keeps the weekly report" |
| Blocked task and busy developer coexist; unknowns stay unknown | Pass | "a waiting task and a busy developer coexist", "unknowns carry no number; editable ones point to a real setting" |
| Parallel gates 2, 5, 3 days take 5; no early slot; no gate skipped, also by typing; retest and patch routes | Pass | "parallel gates of 2, 5 and 3 days take 5, not 10", "no slot before CAB, TCOE and Design for that version", "attempts to skip a gate are refused", "failed release repeats every downstream gate with a new version", "a patch goes through unit testing and all gates, and is not a new use case" |
| 30 seats kept; leave removes the right hours; mentoring uses two people; contract type has no effect | Pass | "role changes keep 30 seats; mentoring uses both people; replacement is slower", "ten days of leave removes exactly 80 hours", "employment category alone changes nothing" |
| Matched events; faster coding may change nothing; no AI benefit leaves costs; zero switch cost | Pass | "alternatives receive the same external events", "faster coding can leave delivery unchanged when approvals constrain", "AI with zero benefit leaves only costs", "zero switch cost creates no penalty" |
| Unfinished work shown; no invented averages; 1,000 runs can be stopped and never freeze the page | Pass | "long horizon exposes unfinished work", "nothing finished means no invented average", browser "Experiments: 100 matched runs, then stop a 1,000-run test" |
| One scenario at a time; hidden facts do not leak; debrief separates known from revealed | Pass | "nothing leaks before the player asks", "exports hide what the player does not know", browser "Crisis…", "All 32 scenarios play to a debrief on screen" |
| Reports, workbook and slides match the run; files reopen; no clipping; unsupported commands change nothing | Pass | "report, workbook and slides show the same counts as the run", "Excel: 11 sheets, filters, frozen headers, safe formulas, totals agree", "PowerPoint: eight slides with the notice, seed and assumptions", browser "Reports: every document prints without clipping…", "Commands…" |
| Works offline with no outside requests | Pass | browser "Launcher serves the game locally; it works with the network off". Every browser check also fails on any outside request |
| A new user can find the issue, decide, compare and explain | Partly | The path is automated and works. No real person has tried it yet |

## Measured time

On the 4-core Linux test machine in Chromium. Your laptop will differ.

| Job | Time |
|---|---|
| Move a dial, see the new result (24 runs) | 0.6 s |
| What matters most (256 runs) | 2.8 s |
| Three simulated years, one run, with other checks running | 2.1 s |
| Strategy: one quarter of the year, with the same quarter unchanged | 0.2 to 0.3 s |
| Strategy: compare a full year in 12 versions | 1.4 to 3.9 s |
| 100 matched pairs, 12 weeks, three options, with other checks running | 7.9 s |
| 1,000 matched pairs, 12 weeks, two options (measured on version 1) | 42 s; longest pause on screen 71 ms |

## Not checked

- A real Windows or Mac computer, and both one-click starters.
- Safari and Firefox.
- Microsoft Excel and PowerPoint. The files were reopened by code and in LibreOffice.
- A real screen reader. Automated accessibility rules found no problems on the screens tested.

## Not built, or simpler than the brief

- The optional local AI model for phrasing. All dialogue is written in advance.
- Editable weights for the decision criteria.
- A separate hours-only view. Hours and AED appear side by side in the measures.
- Screens for flow efficiency, change failure rate and incident recovery time.
- Meeting agenda and follow-up owner as settings. Purpose, people, frequency, day, length and preparation can be set.
- Sliders for stakeholder rivalry, credit and blame.
- Hints in Crisis. The brief asks for no spoilers in one place and optional hints in another. Learning has hints, Crisis has none.
- Research links. Only one of the 13 outside articles in the library was read. The six sources named in Strategy were seen in search results only, because this environment could not open the pages. Both are marked on screen. No source sets a number in the game.

## Open issues

- One quarter is mostly luck. Good decisions can still end in a flat quarter. The review says so and replays the lasting rules. One-off fixes, such as moving one date, are not replayed.
- The fifteen Strategy cases each have one main reason. Real sections usually have a mix.
- How strong each Strategy move is, is an assumption. The Strategy Partner always agrees to more review time after four weeks. In real life they may not.
- The evidence shown in Strategy is a typical half-year in that section. The year then starts from the same first day in every version.
- The control room starts every test on a fresh section with your numbers and rules. It does not start from the exact week you are in.
- Saves live in the browser. Clearing browser data deletes them. Use Saves → Download a backup.
- Opening the file directly and using `npm start` keep separate saves.

## Exact next task

Open the game on the owner's Windows or Mac laptop, play one full quarter on Home, two problems in Strategy and three exercises in Train, download the Excel and PowerPoint files, and open both in Microsoft Office. Fix what breaks. Then add editable decision weights in `src/coach/coach.ts` (`rank`) and `src/ui/Pages.tsx` (`Consulting`).

## Start here (Codex or Claude Code)

```
cd section-head
npm install          # once, needs internet
npm run dev          # http://localhost:4317
npm test             # engine, content, saves, files
npm run build        # writes play/index.html, which is committed
npm run outcomes     # after any engine or case change: redo the Strategy results
npm run e2e          # browser checks on the built file; needs Playwright with Chromium
```

| Folder | Holds |
|---|---|
| `src/engine` | Simulation rules. No screen code. Same seed, same result |
| `src/content` | `problems.ts` Strategy cases and moves, scenarios, assumptions, changes, practice cards, stakeholders |
| `src/nlp`, `src/coach` | Typed commands; advice, diagnosis and debriefs. `turns.ts` weekly play, `calls.ts` predictions, `dials.ts` control room, `strategy.ts` the Strategy year |
| `src/reports`, `src/persistence` | Documents and files; saves and backups |
| `src/ui` | Screens. `Home`, `Strategy`, `Train`, `Control` are the main four; `lab.ts` and `strat.ts` hold their state |

Rules to keep: approvals are never skippable, headcount stays at 30, nothing real is imported, every export says "Fictional simulation • Training only."
