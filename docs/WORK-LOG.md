# Work log

What was done, why, and how it was checked. Newest first.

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
