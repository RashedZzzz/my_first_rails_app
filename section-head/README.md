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

## Your first ten minutes

1. Skip the tour. You are at Monday 09:00 and time is paused.
2. Choose **Ask for a status update**, then **Run to the outcome**. The date is missed.
3. Choose **Try again**, then **Open the review history**. Now you can see what the 80% was hiding.
4. Choose **Check the next dependency**, then **Run to the outcome**. The date is met.
5. Open **Where the paths split** to see the exact moment that mattered.
6. Choose **Go to the sandbox** to run the whole section.

Keyboard only: `Tab` and `Enter` open anything, `Space` plays or pauses, `N` goes to the next event, `C` changes something, `Esc` closes. **Settings → Quiet view** replaces the pictures with lists.

## First three experiments

Open **Experiments**. Each is one click and takes under 15 seconds.

| Test | Question | What 100 fictional runs showed (12 weeks, seed 1) |
|---|---|---|
| Named owners | Do problems surface sooner? | Named owners alone: no clear effect. Written updates: blockers found sooner in 84 of 100, about 0.8 days faster. Deliveries did not rise. |
| ISRP pre-check | Does checking first pay for itself? | ISRP rework fell in 97 of 100, by about 19 hours. Total delivery time barely changed. |
| Urgent reserve | What does holding people back cost? | 30% reserve: urgent work was faster in 96 of 100, but about 280 hours of planned work were lost. 10%: urgent work got slower in 79 of 100. |

These numbers describe the game, not your section.

## Where are the assumptions?

In the game: **What do we actually know?**, at the bottom of the left menu. In the code: `src/content/assumptions.ts`.

## For whoever maintains it

`npm install` once (needs internet), then `npm run dev`, `npm test`, `npm run build`, `npm run e2e`. Status, test evidence and open issues are in `BUILD_STATUS.md`.
