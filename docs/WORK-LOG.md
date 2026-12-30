# Work log

What was done, why, and how it was checked. Newest first.

## 30 December 2026: A2-4, cancelled orders (with Claude Code)

### What was done

- A new message from Shopify, `orders/cancelled`, goes through the queue like a sale. The refunds already worked (A1-3).
- The safety check reads the date of the cancellation too.

### Checked

- 5 new tests: the day of the order, the days of its refunds, the same message twice, a cancellation before its order, and a missed one.
- With signed messages, from the website to a TV connection: the total went down with no sound, 12 ms after the message.
- In the real test store: order #1006 cancelled without a refund. The total went from 250,000 to 205,000 won.

### Not checked yet

- A real cancellation with a refund at the same time.

## 30 December 2026: A2-2, the last 60 days (with Claude Code)

### What was done

- `apps/worker`: the first check of a store imports its history. `saveOldSales` saves a page of orders at once, and counts each day one time.
- `apps/web`: a new connection starts the check at once.
- `packages/connectors`: waits when Shopify says "too many requests".

### Checked

- 4 new tests: the right days in the time zone of the shop, a new sale during the import, too many requests, and when the import starts.
- With the real Shopify: 6 orders and 1 refund of our test store, 250,000 won, as expected. This also tests a missed refund (A2-1).
- 5,000 fake orders are saved in 2 seconds, without the time of Shopify.

### Not checked yet

- A real store with orders on several days.

## 30 December 2026: A2-1, the safety check (with Claude Code)

### What was done

- `apps/worker`: `check.ts` checks each connected store every 10 minutes.
- `packages/connectors`: reads the recent orders with their refunds, and refreshes the tokens.
- `packages/db`: new column `checkedAt` in `store`.

### Checked

- 10 new tests with a real PostgreSQL and a small fake Shopify: several pages, refunds, an old token, a refused token, a store that does not answer.
- With the real Shopify and our test store: one order removed from a copy of the database came back exactly the same, and the token was refreshed.

## 30 December 2026: C1-3, many sales at once (with Claude Code)

### What was done

- `apps/player`: `sale-queue.ts` shows one sale at a time, and groups the sales that wait. The themes will use it too.
- The demo with fake sales (`?demo`) now ends with 10 sales in 5 seconds.

### Checked

- 4 new tests of the queue.
- Test 10 of the plan, on a throwaway database: 10 signed orders in 4.9 seconds, through the website, the queue and the worker, to the player in Chrome. One first sale, one big sale of 9, the right total.

### Not checked yet

- A real Google TV and its loudspeaker.

## 30 December 2026: B1-4, the page inside Shopify (with Claude Code)

### What was done

- `apps/web`: the page inside Shopify shows the plan, the store and how many TVs are connected. It has the button "Open my dashboard".
- New address `/shopify/summary`, signed by Shopify like the others.

### Checked

- 2 new tests with a real PostgreSQL and a real Redis: two accounts, and a request that Shopify did not sign.
- In Chrome, with a stand-in for Shopify: a TV added, a login link, then the button instead of the form.
- In the real Shopify, on our test store: the plan, the login form, the link, then "Open my dashboard" in a new tab.

### Not checked yet

- A real e-mail: the link is still printed in the terminal.

## 30 December 2026: B1-2, the page of the stores (with Claude Code)

### What was done

- `apps/web`: the page "Stores": the status with a clear message, the name, the colour, and how to add a store.
- `packages/db`: `moveStore` moves a store, its sales and its TVs to the account of its owner. New column `storeId` in `login_link`.

### Checked

- 7 new tests with a real PostgreSQL and a real Redis: the right day after the move, another currency, a store with its own owner, the TVs, and a new time zone at the same moment.
- In Chrome, on a throwaway database: a second store added, a store in euros refused, a broken connection, a new name and colour.

### Not checked yet

- The form inside the real Shopify, with a real second store.

## 30 December 2026: B1-3, the page of the TVs (with Claude Code)

### What was done

- `apps/web`: the page "TVs": the list with the status, add with a code, rename, remove.
- The live stream says when a TV is connected, and checks the TV again after each change. A removed TV stops at once.

### Checked

- 6 new tests with a real PostgreSQL and a real Redis: two accounts, the status, a second connection of the same TV, and a removed TV.
- In Chrome, with the player in a second tab: the code, "Connected", a new name, then remove: the player showed a new code.

### Not checked yet

- A real Google TV.

## 30 December 2026: B0-3 and B1-1, login, account and team (with Claude Code)

### What was done

- `apps/web`: login by e-mail link, log out, the account page, the team page, in English and French. A form in the page inside Shopify sends the first link.
- `packages/db`: two tables for the links and the logins. The count of the days moved here, because the worker and the website now both use it.

### Checked

- 23 new tests: links, sessions, invitations, two accounts, the time zone, and sales during a change of time zone.
- 24 checks of the running website, some as an attacker: no login, a false signature, a form from another site, a member who tries to change the team.
- In Chrome, on a test database, with a stand-in for Shopify: the whole path, from the first e-mail to log out. A connected screen got the new name at once.

### Not checked yet

- The form in the real Shopify admin.
- A real e-mail.

## 30 December 2026: C1-1, pairing and live sales on the TV (with Claude Code)

### What was done

- `apps/player`: shows the code of a new TV, keeps its token, plays the live stream, and connects again after a cut.
- `apps/web`: the two pairing addresses for the TV, and the form "Add a TV" in the page inside Shopify (English and French).

### Checked

- 14 new tests: the code, its end after 10 minutes, a double click, another account, too many wrong codes, cuts, a silent server, and the age of a sale.
- The real Google TV app on an Android 16 phone emulator, with a throwaway database and signed fake orders: the code, the pairing, a sale, a restart of the app, two orders during a cut (right total, no old sale shown), and a removed screen.

- On the real test store, with the app on the emulator: a wrong code refused, the right code accepted, then an order of 45,000 KRW shown and heard about half a second after the message of Shopify. Two more orders during a cut: the total was right (180,000 KRW, 4 orders), with no old sound.

### Good to know

- `adb` can crash because of the name of another device on the network. Start it with `ADB_MDNS=0`.

### Not checked yet

- A real Google TV, and its loudspeaker: the sound was measured inside the app.
- A cut of the Wi-Fi itself, for 5 minutes: we stopped the server of the player for about 1 minute.

### Next

- B1-3: a page to see and remove the screens. Until then, a paired TV can only be removed in the database.

## 30 December 2026: A1-4, the live stream to the TV (with Claude Code)

### What was done

- `apps/worker`: tells the screens of the account after each order and refund.
- `apps/web`: `/api/tv/stream`, one open connection for each TV: a snapshot first, then the messages, and a ping every 25 seconds.
- `packages/db`: reads the totals of today for an account.
- `packages/connectors`: reads the product names of an order.
- CI starts Redis for the tests.

### Checked

- 15 new tests with a real PostgreSQL and a real Redis: tokens, two accounts, a sale during the connection, Redis away, midnight, a removed screen, and a TV that does not read.
- The tests fail for each of 9 mistakes put in the code on purpose.
- The whole path on a throwaway database, with signed fake orders: a sale reaches the client in less than 0.1 second. The totals are right after a restart of the worker, a restart of the website, and a lost connection. No old sale rings.
- No customer detail in the messages or in the log.

### Good to know

- The test store still sends its orders without the product names. Opening the app page in Shopify, with the tunnel on, adds them.

### Not checked yet

- A real TV, and an order of the real test store. Both come with C1-1.
- The stream through the tunnel or a server on the internet.

### Next

- C1-1: the pairing code on the TV, and the player connected to the stream.

## 30 December 2026: A1-1, connect a Shopify store (with Claude Code)

### What was done

- `apps/web`: the page inside Shopify (English and French), the connection of a store, and the uninstall message.
- `packages/connectors`: the check of the Shopify ID token, the token exchange, and the order messages of a store.
- `packages/db`: encryption of the tokens. A migration stores when a store was connected.
- `start.sh` writes a new `TOKEN_KEY` in `.env` when there is none.

### Checked

- 12 tests, most with a fake Shopify and a real PostgreSQL: install, open again, 3 tabs at once, uninstall, reinstall, a late uninstall message, false tokens, and errors at Shopify.
- The tests fail when the lock or the date check is removed from the code.
- No token in the log, and none readable in the database.
- On the real test store: install, then an order of 45,000 KRW stored and counted in the total of the day, then uninstall (token deleted, order kept), then reinstall (same store, new token, messages on again).

### Good to know

- Shopify asks for a passkey before it releases a new version of the app.
- The test app opens `/shopify` at the address of the tunnel. When the tunnel is off, the page does not open and orders do not arrive. If Shopify has removed the messages after many failures, opening the page puts them back.

### Not checked yet

- A store outside our Shopify organization.

## 30 December 2026: A1-3, the sales engine (with Claude Code)

### What was done

- `apps/worker`: stores each order and refund once, and counts the day total in the time zone of the account.
- `packages/db`: the database client, and a migration: an order without an exchange rate has no display amount.
- `COUNT_TEST_ORDERS`: counts test orders on staging. The worker refuses to start with it in production.

### Checked

- 13 tests on a real PostgreSQL: the same order 3 times, 40 orders at once, test, cancelled and 0 orders, 23:59 and 00:01, a day of 25 hours, refunds, and other currencies.
- The tests fail when the store lock or the time zone is removed from the code.
- Website, queue, worker and database together, with signed fake messages: a refund before its order, then the same order 3 times. The total was right.

### Not checked yet

- A real Shopify order. The database has no store until A1-1, so the worker refuses real orders for now.

### Next

- A1-1: install the Shopify app, and store its token encrypted.

## 30 December 2026: C0-3, a small Google TV app (with Claude Code)

### What was done

- `apps/google-tv`: an Android TV app that opens the player on the whole screen. If the player cannot be reached, it shows a message and tries again every 5 seconds.
- `apps/player`: a short chime at each sale. In a normal web browser it stays silent until someone clicks the page.

### Checked

- On an Android 16 phone emulator: Android measured the chime at each sale, with no touch on the screen.
- Home key: the page is emptied. Back key: the app closes. Page crash: the player comes back. Player not reachable, then back: it reconnects.

### Not checked yet

- A real Google TV or stick: speed, sound on the TV, the remote control, and the app in the launcher.

## 30 December 2026: A1-2, orders and refunds in the queue (with Claude Code)

### What was done

- `apps/web`: one shared check for all Shopify messages, a new address for refunds, and the queue.
- `apps/worker`: takes each order and refund from the queue, and logs it. A1-3 will store it.
- `packages/connectors`: reads a refund. `packages/shared`: the type of a queue message.

### Checked

- Tests: false signatures never enter the queue, no customer detail in the queue or the log, refunds without money, and the queue being down.
- Signed fake messages on a running website, worker and Redis: the same order sent 3 times and the same refund sent twice were each handled once.
- With Redis stopped, the website answered 503 after 3 seconds. When Redis came back, the same order was accepted, and queued once.
- From the Shopify test store: a real order of 45,000 KRW and a real refund of 20,000 KRW reached the worker, with no customer detail in Redis or the logs. The test connection was removed after the test.

### Good to know

- The example refund on shopify.dev has no currency. The real one has it.

### Not checked yet

- A refund in another currency, and a refund paid back by a real payment provider.

### Next

- A1-3: store the sales, and count the day totals.

## 30 December 2026: A0-2, receive a Shopify order (with Claude Code)

### What was done

- `packages/connectors`: checks the Shopify signature, and reads only the id, amount, country, channel, test flag and date of an order.
- `apps/web`: the address `/webhooks/shopify/orders-create` logs each real order.
- New setting `SHOPIFY_CLIENT_SECRET`. The real value goes in `.env` only.

### Checked

- Tests: true and false signatures, prices in EUR, USD and KRW, an order it cannot read, and no customer detail in the log.
- Signed fake orders sent to the running website.
- The Shopify rules were read on shopify.dev, API version 2026-10.

- A real order from the Shopify test store, on 30 December: 45,000 KRW, country `KR`. It was logged 4 seconds after it was made, with no customer detail.

### Good to know

- The test app has `read_orders` and `read_products` only, and Level 1 customer data.
- To receive orders on a Mac, Shopify needs a public address. The free Cloudflare addresses did not work. A named Cloudflare tunnel on our own domain did.
- The test connection was removed after the test. A1-2 will create the lasting one.

### Not checked yet

- An order paid through the online shop, a POS order, and an order in another currency.
- The 9 data protection questions in the settings of the Shopify app are not answered. They are needed before the app goes to review.

### Next

- A1-2: put the orders in the queue, and add refunds.

## 30 December 2026: A0-4, messages and database from the war plan (with Claude Code)

### What was done

- The first messages were written before reading page 5 of the plan, and were wrong. They now match it: 6 message types, two amounts for each sale, totals inside the sale, and the types of the pairing routes.
- The TV screen uses the new messages. It ignores a sale it has already shown, and shows the country.
- `packages/db`: the 11 tables of page 4 and the first migration, with Prisma 7.
- `npm run db:migrate` applies the migrations. `./start.sh` now does it at each start.

### Checked

- A test compares the fake sales with the example of page 5.
- The migration on an empty PostgreSQL 16. A second run changes nothing, and the tables match the schema file.
- With sample orders in Seoul time: 23:59 and 00:01 are two days, test, cancelled and 0-amount orders do not count, a refund lowers its own day, a EUR order adds won, and the same order cannot be saved twice.
- Deleting an account deletes its stores, orders, refunds and settings.
- Type check, tests and build. The screen in Chrome.

### Not checked yet

- The agreement of A, B and C on the messages, which the plan asks for.
- A real TV.

### Next

- A0-2: the Shopify test app. It needs Shopify Partner access.
- The Prisma client is not installed yet. Add it when the worker first reads or writes orders.

## 30 December 2026: TV screen plays the fake sales (with Claude Code)

### What was done

- `apps/player` plays `fakeMessages` in a loop: store name, day total, number of orders, and a card for each sale.
- `money.ts` shows money with cents only for currencies that have them.
- It is a simple demo. The themes (C) will replace the look.

### Checked

- In Chrome at 1920x1080 and 1280x720. Type check, tests and build.

### Not checked yet

- A real TV or the Google TV stick.
- Sound: not built yet. Browsers block sound until someone clicks the page.

## 30 December 2026: A0-4, messages proposal, and the A0-1 Docker test (with Claude Code)

### What was created

| File | Why |
|---|---|
| `packages/shared/src/messages.ts` | Proposed messages from the server to the screen |
| `packages/shared/src/fake.ts` | A short fake day, so B and C can build without a server |
| `packages/shared/src/fake.test.ts` | Checks that the fake totals follow the fake sales |

To use them: `import { fakeMessages, type ScreenMessage } from "@tadaboard/shared"`.

### Checked

- `./start.sh` with Docker on an Apple silicon Mac: PostgreSQL 16 and Redis 7 answer, the worker is ready, both pages answer.
- Type check, tests and build.

### Not checked yet

- The messages against page 5 of the plan: that page is not in the repo.

### Next

1. Compare the proposal with page 5, and answer the A0-4 questions in `DECISIONS.md`.
2. Add Prisma and the database schema.

## 30 December 2026: A0-1, first push and CI (with Claude Code)

### What was done

- The first commit was pushed to `main` on GitHub.
- `actions/checkout` and `actions/setup-node` went from v4 to v7, because v4 uses Node 20, which GitHub has deprecated.

### Checked

- CI on GitHub passes: install, type check, test and build. It passed before and after the version change.
- The Node 20 warning is gone.

### Problem found and fixed

The push was refused twice. The first GitHub account had read access only. The second login did not have the `workflow` permission, which GitHub needs when a push contains a CI file.

### Not checked yet

- The real PostgreSQL and Redis: Docker is still not installed on this Mac.

### Next

1. Install Docker Desktop, then run `./start.sh`.
2. Put `CLAUDE.md` from Arthur at the root.
3. Run the project on each Mac and do the review.
4. Do A0-4 (shared types), so B and C can work with fake data.

## 30 December 2026: A0-1, project skeleton (with Claude Code)

### What was created

| File or folder | Why |
|---|---|
| `apps/web` | Website with one simple page, React Router 7 |
| `apps/worker` | Checks that PostgreSQL and Redis can be reached, then waits |
| `apps/player` | TV screen with one line of text |
| `packages/shared` | Shared code. Today: reads settings and stops if one is missing |
| `packages/themes`, `packages/connectors` | Empty places for later tasks |
| `docker-compose.yml` | PostgreSQL 16 and Redis 7 for local work |
| `start.sh` | One command: checks Node and Docker, installs, starts everything |
| `.github/workflows/ci.yml` | GitHub checks types, tests and build |
| `.env.example` | Example local settings. The real `.env` never goes to GitHub |
| `docs` | Decisions, progress, ideas and this log |

### Checked on Node 22

- Clean install, type check, 1 test and build.
- The three apps start together, and both pages answer.
- `start.sh` shows a clear message for a wrong Node version or missing Docker.

### Problem found and fixed

The player used a variable named `screen`, which already exists in browsers. It was renamed `root`.

### Not checked yet

- The real PostgreSQL and Redis: Docker is not installed on this Mac. Simple stand-in ports were used.
- CI on GitHub: the repo does not exist yet.

### Next

1. Install Docker Desktop and Node 22, then run `./start.sh`.
2. Put `CLAUDE.md` from Arthur at the root.
3. Make the first commit and push to GitHub when the repo is ready.
4. Do A0-4 (shared types), so B and C can work with fake data.
