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

## Questions for Arthur

1. If one account has several Shopify stores, which store pays?
2. Which sprint 4 tasks must be finished before the submission on 5 March?
3. Where do the currency exchange rates come from?

## Questions for the team (A0-4)

- What exactly do the `snapshot`, `totals` and `settings` messages contain? Proposal in `packages/shared/src/messages.ts`, to check against page 5 of the plan.
- Is a separate `sale` message right for the sound and the show? The proposal assumes yes.
- Does an order still count in `orders` after a full refund? The proposal assumes yes.
- When an order is in another currency, does the screen show that currency or the one of the account?
