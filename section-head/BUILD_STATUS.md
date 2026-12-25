# Build status

Version 1.0.0. Engine 1.0.0. Last full check: 25 December 2026.
122 of 122 engine and content tests passed (`npm test`, 10 s). 19 of 19 browser checks passed (`npm run e2e`, 20 s).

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
| Three simulated years, one run | 1.9 s |
| 100 matched pairs, 12 weeks, three options, with other checks running | 8.9 s |
| 1,000 matched pairs, 12 weeks, two options | 42 s; longest pause on screen 71 ms |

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
- Research links. Only one of the 13 outside articles was read. The rest are marked "Further reading, not checked".

## Open issues

- Saves live in the browser. Clearing browser data deletes them. Use Saves → Download a backup.
- Opening the file directly and using `npm start` keep separate saves.

## Exact next task

Open the game on the owner's Windows or Mac laptop, play the Thursday promise, download the Excel and PowerPoint files, and open both in Microsoft Office. Fix what breaks. Then add editable decision weights in `src/coach/coach.ts` (`rank`) and `src/ui/Pages.tsx` (`Consulting`).

## Start here (Codex or Claude Code)

```
cd section-head
npm install          # once, needs internet
npm run dev          # http://localhost:4317
npm test             # engine, content, saves, files
npm run build        # writes play/index.html, which is committed
npm run e2e          # browser checks on the built file; needs Playwright with Chromium
```

| Folder | Holds |
|---|---|
| `src/engine` | Simulation rules. No screen code. Same seed, same result |
| `src/content` | Scenarios, assumptions, changes, practice cards, stakeholders |
| `src/nlp`, `src/coach` | Typed commands; advice, diagnosis and debriefs |
| `src/reports`, `src/persistence` | Documents and files; saves and backups |
| `src/ui` | Screens |

Rules to keep: approvals are never skippable, headcount stays at 30, nothing real is imported, every export says "Fictional simulation • Training only."
