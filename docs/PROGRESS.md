# Progress

## Sprint 0 (4 to 15 January)

| Task | Status | Note |
|---|---|---|
| A0-1 | In progress | Skeleton written and on GitHub, CI passes, Docker test passes. Left: add `CLAUDE.md`, run on each Mac, review |
| A0-2 | In review | A real order from the test store reached the website and was logged on 30 December. Left: review |
| A0-3 | In review | Yes, the country arrives without address access. See `DECISIONS.md` |
| A0-4 | In review | Messages match page 5, 11 tables match page 4. Left: review, and agreement of A, B and C on the messages |
| A0-5 | Not started | Needs the server |
| B0-1, B0-2 | Not started | |
| B0-3 | In review | Login by e-mail link, log out, and a menu. Left: an e-mail service, needed before staging, review |
| C0-1, C0-2 | Not started | Need the demo themes file and the Google TV stick |
| C0-3 | In progress | The Google TV app opens the player, and the sound plays with no click, on an Android 16 phone emulator. Left: a real Google TV, review |

## Sprint 1

| Task | Status | Note |
|---|---|---|
| A1-1 | In review | Install, uninstall and reinstall worked on the real test store on 30 December. Left: review |
| A1-2 | In review | A real order and a real refund from the test store went through the queue to the worker on 30 December. Left: review |
| A1-3 | In review | Orders and refunds are stored once, and the day totals are counted. A real order was stored and counted on 30 December. Left: review |
| A1-4 | In review | A sale goes from a signed order to the live stream, and the totals are right after a restart or a lost connection. Left: review |
| C1-1 | In review | The demo of 29 January works on an emulator: a real order of the test store rings on the Google TV app, and after a cut the total is right with no old sound. Left: a real Google TV, review |
| B1-1 | In review | The name, the time zone and the team can be changed, on a test database. Left: the form in the real Shopify, review |
| B1-3 | In review | A page shows the TVs and their status, adds one with its code, renames and removes it. A removed TV stops at once. Left: a real TV, review |
| B1-2 | In review | A page shows the stores and their status, and changes their name and colour. An owner adds a second store with a link by e-mail. Left: the real Shopify, review |
| B1-4 | In review | The page inside Shopify shows the plan, the store and the TVs, and opens the dashboard. Tested in the real Shopify. Left: review |
| C1-3 | In review | 10 orders in 5 seconds show the first sale, then one big sale, with the right total. Left: a real Google TV, review |

## Sprint 2

| Task | Status | Note |
|---|---|---|
| A2-1 | In review | Every 10 minutes, the worker reads the recent orders of each store. A missing order came back from the real Shopify on 30 December. Left: review |
| A2-2 | In review | A new store gets its last 60 days of orders and refunds as soon as it connects. The total of the real test store was right on 30 December. Left: show the comparison with yesterday on the TV (a theme or C2-2), review |
| A2-4 | In review | A cancelled order leaves the total with no sound, and its refunds too. A real cancellation in the test store lowered the total on 30 December. Left: review |
