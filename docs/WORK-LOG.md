# Work log

What was done, why, and how it was checked. Newest first.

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
