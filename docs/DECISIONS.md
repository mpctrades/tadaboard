# Decisions

## From the war plan (28 December 2026)

- A sale counts when the order is created. Test, cancelled and 0-amount orders do not count.
- `COUNT_TEST_ORDERS` is a staging switch, always off in production.
- The day follows the time zone of the account.
- Day total = sales of the day minus refunds made that day.
- Money is stored as the smallest unit plus the currency, never a decimal. KRW and JPY have no cents.
- No customer name, e-mail, phone or street in the database, the logs or on the screen.
- Shopify scopes: `read_orders` and `read_products` only. A new scope needs Arthur's approval.

## Made during A0-1 (to confirm in review)

- npm workspaces hold the apps and packages in one repo.
- React Router stays on version 7, as the plan says, although version 8 exists.
- Vite 7 and TypeScript 5 are used with React Router 7.
- Local PostgreSQL uses port 5433 and Redis 6380, to avoid a clash with other installs.
- Prisma is added in A0-4, with the database schema.

## Made during A0-4 (to confirm in review)

- The messages in `packages/shared` follow page 5 of the war plan, and the 11 tables follow page 4.
- Prisma stays on version 7. Version 8 is a new design, and its setup guide targets PostgreSQL 18; we use 16.
- The database has its own package, `packages/db`, so it never reaches the code of the TV screen.
- Test, cancelled and 0-amount orders are stored but do not count. If an order is cancelled later, it can then leave the total.
- An order and its refunds are stored twice: as paid by the customer, and in the account currency. The totals use the second one.

## Made during A0-2 (to confirm in review)

- Shopify sends orders to `/webhooks/shopify/orders-create`. A false signature gets 401. An order we cannot read gets 422, so Shopify sends it again.
- We read the text id (`admin_graphql_api_id`) of an order. The number `id` is too long for JavaScript, which would change its last digits.
- `amount` is `presentment_money`: what the customer paid.
- The Shopify app must use `include_fields`, so names, e-mails, phones and streets never reach our server.
- **A0-3, answer: yes, the shipping country arrives without address access.** Tested on 30 December 2026 on the test store, API version 2026-10. The app had Level 1 customer data only, with no access to name, e-mail, phone or address, and received `KR`.
- An order made by hand in the Shopify admin arrives with `test: false`, even in a test store. It is read as an `online` sale.

## Made during A1-2 (to confirm in review)

- The website checks the signature, puts the order or refund in the queue (BullMQ, in Redis), and answers. The worker does the rest.
- If Redis does not answer in 3 seconds, the website answers 503, so Shopify sends the message again.
- The Shopify id of the order or refund is the job id, so a message sent again is queued once. Finished jobs are remembered for 2 days, failed jobs for 14. A1-3 must also refuse duplicates in the database.
- Refunds arrive at `/webhooks/shopify/refunds-create`. The amount is the sum of the refund transactions, successful or pending. A refund that gives no money back is ignored.
- Shopify sends the order id of a refund as a number that is too long for JavaScript. We keep it as a text.

## Made during C0-3 (to confirm in review)

- The team is two people. One does Google TV, the engine and the website. The other does Apple TV, which has not started.
- The Google TV app is in `apps/google-tv`: Kotlin, one screen, no extra library. It opens the player in a WebView.
- The app id is `com.mpctrades.tadaboard`. It can change until the first upload to Google Play, never after.
- It runs on Android 8 and newer.
- The app empties the page when the user leaves it, so no sale rings in the background.
- The first sale sound is made by the code, so it needs no licence.

## Made during A1-3 (to confirm in review)

- After each order or refund, the worker counts that day again from the stored orders. It never adds to the old total, so a message that comes twice cannot change it.
- When a customer pays in another currency, the total uses the amount in the currency of the shop, which Shopify sends with the order. A refund uses the rate of its order.
- If the shop does not use the account currency either, the order is stored but does not count. This waits for the exchange rates (A2-3).
- A refund that arrives before its order is tried again, for about 2 minutes. Then it stays in the queue as failed for 14 days.
- The refund of an order that does not count does not lower the total.
- The tests of the sales engine use a real PostgreSQL, also in CI. On a Mac, Docker must run.

## Made during A1-1 (to confirm in review)

- The merchant opens our page inside Shopify, and the page connects the store. We use token exchange, the way Shopify asks for this kind of app.
- Shopify now requires tokens that expire: 1 hour, plus a refresh token of 90 days. We store both. The safety check (A2-1) refreshes them.
- The tokens are encrypted with AES-256-GCM. The key is `TOKEN_KEY`, in `.env` only. If it is lost, every store must connect again.
- Each opening of the page renews the token, and restores the order messages if some are missing.
- The first installation creates the account, with the name, currency and time zone of the shop. Later installations keep the account, its sales and what the user changed.
- After an uninstall, the token is deleted at once. The sales stay until Shopify asks to erase them (A3-2).

## Made during A1-4 (to confirm in review)

- The TV opens `/api/tv/stream` with its token in the `Authorization` header, never in the address. The browser's own `EventSource` cannot send a header, so the player must read the stream with `fetch` (C1-1).
- We store only a hash of the token. The screen finds its account from it, so a TV cannot ask for the sales of another account.
- The worker sends each message through Redis, on one channel for each account. Redis keeps nothing: after any interruption the TV gets a new snapshot, with no sound.
- A sale that arrives while a TV is disconnected is in its total, but does not ring later.
- Only a new order that counts rings. A duplicate, a refund, a test order or an order at 0 sends the totals quietly.
- If the worker stops between saving an order and telling the screens, that order updates the total without ringing.
- The product names now come with the order, for the screen. They are not stored. The pictures come later.
- With each ping (25 seconds) we check that the screen still exists, and send new totals after midnight.
- `soundOn` is always true and `goalPct` is always null until B2-1 and B2-3.
- The tests also need Redis, also in CI.

## Made during C1-1 (to confirm in review)

- For now the merchant types the code of a TV in our page inside Shopify. Shopify already checks who they are, so this needs no login. The screens page (B1-3) comes later, and removes a screen.
- A code has 6 characters, without 0, O, 1, I and L. It works once and for 10 minutes.
- After 10 wrong codes in 10 minutes, a shop is blocked until the 10 minutes are over.
- The TV makes no choice: it keeps its token, and connects again by itself. After a cut it waits 1 second, then up to 10.
- The token is made from the secret of the TV. If the answer is lost, the TV asks again and gets the same one.
- The age of a sale uses the clock of the server, because the clock of a TV can be wrong.
- The player and the website share one address. On a Mac, Vite passes `/api` to the website. The server must do the same (A0-5), and limit the requests for new codes.
- The fake sales are still there: open the player with `?demo`.

## Made during B0-3 and B1-1 (to confirm in review)

- No passwords. A login link works once, for 15 minutes. An invitation works for 7 days, and a login for 30 days.
- The link opens a page with a button, because some e-mail programs open every link to check it.
- The first person who asks for a link in our page inside Shopify becomes the owner of the account. Any person who can open the app in Shopify can be that person.
- One person has one account. If an address already has another account, only the e-mail says so, never the page.
- The owner adds and removes people. A member can change the name and the time zone.
- An account has one owner, who cannot be removed. Passing it to another person is not possible yet.
- A new time zone counts all the past days again, in the same transaction. A sale at that moment waits, then uses the new time zone.
- After a change, each TV gets a new snapshot, with no sound. We do not use the `settings` message for this.
- The currency cannot be changed: the stored amounts use it (A2-3).
- We have no e-mail service yet. On a Mac the e-mail appears in the terminal. In production, sending fails on purpose, so no link reaches a log.
- The server must limit the requests for each visitor (A0-5). We already limit the e-mails for each address.

## Made during B1-3 (to confirm in review)

- Every person of the team can add, rename and remove a TV.
- "Connected" is kept in Redis for 70 seconds, and renewed with each ping. After a power cut, a TV can look connected for up to 70 seconds.
- A TV can be added from the website and from the page inside Shopify. Both share the limit of 10 wrong codes for each account.
- There is no limit on the number of TVs yet.

## Made during B1-2 (to confirm in review)

- To add a second store, the owner installs Tadaboard in it, opens it in Shopify and types their e-mail. The link in the e-mail adds the store to their account.
- The sales and the TVs of the store come too. Its days are counted again with the time zone of the account.
- A store whose account already has people never moves. Only an owner can add a store, not a member.
- All stores of one account must have the same currency until A2-3.
- Every person of the team can change the name and the colour of a store.
- To disconnect a store, the merchant removes the app in Shopify.

## Made during B1-4 (to confirm in review)

- The page shows the plan saved in the account, "Solo" for everyone until the payment exists (A3-1).
- "Open my dashboard" opens our website, which asks for a login. Being in the Shopify admin is not enough: some of its users are not in the team.
- The form for the login e-mail shows only until the account has an owner.
- The page shows no e-mail, no name of a person and no sales, because everyone who can open the app in Shopify sees it.

## Made during C1-3 (to confirm in review)

- A sale shows for 5 seconds. The sales that arrive during this time wait, then show together as one big sale: their sum, their number and their countries.
- The first sale never waits. Another one can wait up to 5.5 seconds, but the day total changes at once.
- One sound for each card, not for each sale. The big sale has a longer sound.

## Made during A2-1 (to confirm in review)

- The check reads the orders changed since the last good check, with 10 minutes more. After a long stop, it reads all the missed time. Shopify gives the last 60 days only.
- It leaves an order of less than 2 minutes to its message, which has the products and the sound. A sale found by the check changes the total with no sound, because it is more than 60 seconds old.
- It also refreshes the token, and asks again for the order messages when some are missing: Shopify stops sending them to an address that does not answer.
- A store is "broken" only when Shopify refuses our token. After a network problem, the next check tries again. The alert to the team is A2-5.
- A sale that can never be saved is tried again for one day, then left. The log says which one.
- The worker now needs the Shopify settings, `TOKEN_KEY` and `PUBLIC_URL`. Without them it still handles the sales, and says that the check is off.

## Made during A2-2 (to confirm in review)

- The import is the first safety check of a store: it reads 60 days instead of some minutes. It starts when the merchant connects the store, or at the next check if that fails.
- If the import stops in the middle, the next check starts it again. The orders already saved do not count twice.
- An imported order never rings.
- When Shopify says "too many requests", we wait 2 seconds and try again, 10 times at most.
- The day totals of yesterday are ready, but no message carries them to the TV yet: a change of page 5 needs the agreement of A, B and C. Proposal: compare with yesterday at the same hour, because a full day would make each morning look bad.

## Made during A2-4 (to confirm in review)

- A cancelled order does not count at all: it leaves its own day, and its refunds leave their days. A cancellation of an order of last week changes last week, not today.
- Shopify tells us with a new message, `orders/cancelled`. Each store gets it at its next safety check. The check also finds the cancellations that never arrived.
- The order stays in the database, with the date of the cancellation.

## Questions for Arthur

1. If one account has several Shopify stores, which store pays?
2. Which sprint 4 tasks must be finished before the submission on 5 March?
3. Where do the currency exchange rates come from? Needed only when a shop and its account use different currencies.

## Questions for the team (A0-4)

Page 5 does not answer these. The code holds a small proposal, marked `PROPOSAL`.

- What do `snapshot` and `settings` contain? Proposal: `snapshot` = settings + totals; `settings` = account name, currency, theme, sound on or off.
- Is `goalPct` null when there is no goal, and `image` null when a product has none? Proposal: yes.
- Does an order still count in `orders` after a full refund? Proposal: yes.
- Which user roles exist? Proposal: owner and member.
