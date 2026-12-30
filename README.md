# Tadaboard (working name)

Live store sales on a TV, with a sound and a show at each sale.

## Start

You need Node 22 and Docker Desktop (open and running). Then:

    ./start.sh

| What | Address |
|---|---|
| Website | http://localhost:5173 |
| Screen (player) | http://localhost:5174 (fake sales: http://localhost:5174/?demo) |
| PostgreSQL | 127.0.0.1:5433 |
| Redis | 127.0.0.1:6380 |

Press Ctrl+C to stop the apps, then `npm run db:down` to stop the databases. Your data is kept.

## Checks

    npm run typecheck
    npm test
    npm run build

GitHub runs the same three checks on every pull request.

## Folders

| Folder | Role | Owner |
|---|---|---|
| apps/web | Website and Shopify page | B |
| apps/worker | Queue and sales engine | A |
| apps/player | The TV screen | C |
| packages/shared | Types and contracts | All |
| packages/db | Database tables and migrations (Prisma) | A |
| packages/themes | Theme engine and themes | C |
| packages/connectors | Shopify, later WooCommerce | A |
| docs | Decisions, progress, ideas, work log | All |
