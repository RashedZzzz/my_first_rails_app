# Section Head | Demand to Delivery

A practice game about running a software and AI delivery section. Everyone and everything in it is invented.
**Fictional simulation • Training only.**

## Start

| Computer | Do this |
|---|---|
| Any | Double-click `play/index.html`. Chrome or Edge is best. |
| Windows | Or double-click `Start on Windows.bat` |
| Mac | Or double-click `Start on Mac.command` |

Nothing to install. No internet, account or key. If a Mac blocks the starter, open `play/index.html` instead.

Your game is saved in the browser on this computer. Use the same browser each time, and do not use a private window. For a copy you control: **Saves → Download a backup**.

If the page stays blank, use Chrome or Edge. If you have Node.js, `npm start` opens the same game at `http://127.0.0.1:4318`, with nothing to install first. Saves from the two ways of opening are separate. Move them with a backup.

## Five places

| Tab | What it is for |
|---|---|
| **Home** | Run your section one week at a time. One decision a week. Twelve weeks make a quarter |
| **Strategy** | Five problems you know, three possible reasons for each. Find the reason, choose up to three moves, live with them for a year, then see what fits and why |
| **Train** | 32 short exercises. Choose, predict what will happen, say how sure you are, then see |
| **Control room** | Move a dial and see 12 weeks played 24 times. Find out what matters most |
| **Reports** | Weekly status, Excel, slides and 22 more documents, made from your run |

Everything else is under **More**: the operations floor, the workflow, 17 section views, experiments, crisis, career and consulting.

## Your first ten minutes

1. **Home.** Skip the tour. Pick one of the three choices, then **Run the week**. Play two or three weeks. Select a team to ask why it is on or off track. Green means no problem was *reported*.
2. **Strategy.** Start **We keep missing our dates**. Ask two questions, name the reason, pick your moves, predict, and run four quarters. Then open **Same move, different reason**.
3. **Train.** Start **The Thursday promise**. Choose **Check the next dependency**, predict the finish date, then see it played 20 times against every other choice.
4. **Control room.** Select **What matters most?** Then set **Safety margin on dates** to +30% and watch dates met.
5. Select **Play this world** to run your section that way, or finish your quarter on Home. The review replays your rules over 24 other quarters, so you can tell skill from luck.

Keyboard only: `Tab` and `Enter` open anything, `C` changes something, `Esc` closes. On the floor, `Space` plays or pauses and `N` goes to the next event. **Settings → Quiet view** replaces the pictures with lists.

## What Strategy teaches

The same problem can have different reasons, and a move that works for one can do nothing for another. "Unfinished work" after half a year, middle of 16 fictional runs:

| Move | Every request gets a yes | The way out is too narrow | Leads are buried in reports |
|---|---|---|---|
| Change nothing | 129 | 88 | 111 |
| Say no to the lowest-value third | **81** | **52** | **71** |
| Stop half the reports | 126 | 88 | **72** |
| Release small changes together | 129 | **60** | 109 |
| One name on every open reply | 128 | 88 | 127, worse |
| Give everyone an AI assistant | 126 | 89 | 120, worse |

Bold means clearly better. In a hurry? **Just show me the answers** opens this for any problem, with how to do each move, the trap, and what to do on Monday. **Use this on a real decision** gives you five questions on one page. It stays in your browser. Use general words, no company data.

## What the control room shows on day one

| Dial | Dates met, low to high setting |
|---|---|
| ISRP review time, 2 to 6 hours a day | 18% → 50% |
| Safety margin on dates, none to +50% | 37% → 63% |
| Sent back by ISRP, 5% to 40% | 48% → 30% |
| New requests, 2 to 5 a week | 45% → 30% |
| Active jobs each, urgent reserve, coding assistant, large projects | No clear effect |

Middle of 16 fictional runs of 12 weeks. A safety margin keeps more promises. It does not make work faster.

## First three experiments

Open **More → Experiments**. Each is one click and takes under 15 seconds.

| Test | Question | What 100 fictional runs showed (12 weeks, seed 1) |
|---|---|---|
| Named owners | Do problems surface sooner? | Named owners alone: no clear effect. Written updates: blockers found sooner in 84 of 100, about 0.8 days faster. Deliveries did not rise. |
| ISRP pre-check | Does checking first pay for itself? | ISRP rework fell in 97 of 100, by about 19 hours. Total delivery time barely changed. |
| Urgent reserve | What does holding people back cost? | 30% reserve: urgent work was faster in 96 of 100, but about 280 hours of planned work were lost. 10%: urgent work got slower in 79 of 100. |

These numbers describe the game, not your section.

## Where are the assumptions?

In the game: **More → What do we actually know?** Your own numbers there also reach Home, the control room and experiments. In the code: `src/content/assumptions.ts`.

## For whoever maintains it

`npm install` once (needs internet), then `npm run dev`, `npm test`, `npm run build`, `npm run e2e`. Status, test evidence and open issues are in `BUILD_STATUS.md`.
