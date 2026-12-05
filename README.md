# Relay

**Visual workflow automation with a Postgres-backed execution engine.**

Relay is a small, complete automation studio: a drag-and-drop DAG editor, typed nodes, a durable queue, a worker pool, live run logs, retries, encrypted credentials, and a full execution trail. It is built to be understood — every guarantee maps to code you can read.

> **Full rationale, module map, language choices, and end-to-end workflow:** [PROJECT_DETAILS.md](PROJECT_DETAILS.md)
> **Viva and interview question bank:** [VIVA_PREP.md](VIVA_PREP.md)

![Relay workflow builder](docs/screenshots/builder.png)

## What it does

- **Visual builder** — React Flow canvas with triggers, actions, logic nodes, true/false branches, drag-to-connect, validation, and keyboard save (`⌘/Ctrl + S`).
- **Durable execution** — runs are persisted and claimed from Postgres with `FOR UPDATE SKIP LOCKED`. No Redis, no external broker.
- **Real retries** — HTTP and AI nodes retry with exponential backoff; each attempt is stored on the node run.
- **Live telemetry** — the worker writes `run_events`; the browser consumes them over SSE. Every node has an input, output, duration, attempt count, and error field.
- **Timezones matter** — timezone-aware cron schedules with a delayed scheduler tick, pause/activate semantics, and draft safety.
- **Secrets** — reusable bearer/basic/API-key credentials encrypted with AES-256-GCM; plaintext never reaches the browser.
- **AI without lock-in** — works with any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter, Ollama). Without a key it runs in clearly labeled simulated mode.
- **One-click demo** — provisioning a guest workspace with four workflows and two weeks of synthetic runs, or sign in to the seeded `demo@relay.dev` account.

## Screens

| Overview                                     | Workflows                                    |
| -------------------------------------------- | -------------------------------------------- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Workflows](docs/screenshots/workflows.png) |

| Run trail                                      |
| ---------------------------------------------- |
| ![Run detail](docs/screenshots/run-detail.png) |

## Stack

| Layer      | Choice                                                                |
| ---------- | --------------------------------------------------------------------- |
| Web        | Next.js 16 (App Router), React 19, TypeScript                         |
| Styling    | Tailwind CSS 4, custom design system                                  |
| Canvas     | React Flow 13 (`@xyflow/react`)                                       |
| Data       | Postgres 17, Drizzle ORM, `postgres.js`                               |
| Auth       | Opaque sessions (SHA-256 at rest), scrypt passwords, httpOnly cookies |
| Worker     | Node + `tsx`, concurrency pool, scheduler, reaper                     |
| Realtime   | Server-Sent Events (SSE), append-only run events                      |
| Validation | Zod 4 + a shared graph validator used by the API and worker           |
| Tests      | Vitest (36 unit tests), TypeScript, Biome                             |
| CI/CD      | GitHub Actions, Dockerfile                                            |

## Architecture

```text
Browser (React Flow builder + SSE console)
   │  REST / SSE
   ▼
Next.js route handlers ──► Postgres 17 ◄── Worker pool (tsx)
   │                          │
   │                          ├─ workflows (graph JSONB)
   │                          ├─ runs (queue table)
   │                          ├─ node_runs (per-step state)
   │                          ├─ run_events (SSE cursor)
   │                          ├─ schedules (cron state)
   │                          └─ credentials (AES-256-GCM)
   ▼
Worker executes nodes ──► HTTP APIs / OpenAI-compatible endpoints
```

The web process **never executes user workflows**. It validates graphs, writes queued runs, and streams events. A separate long-running worker owns execution, retries, sandboxed code, and outbound HTTP — keeping long work out of the request path.

Read the full write-up at **`/architecture`** in the running app, or see [the implementation notes](app/architecture/page.tsx).

### Queue claim

```sql
UPDATE runs
SET status = 'running', started_at = now()
WHERE id = (
  SELECT id FROM runs
  WHERE status = 'queued'
  ORDER BY created_at
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, workflow_id;
```

### Execution model

- The graph is validated on save and again by the worker: exactly one trigger, no cycles, no orphans, valid branch handles, valid cron.
- Nodes execute in topological order. Condition nodes activate only one outgoing branch; nodes with no active incoming edge are marked **skipped**.
- HTTP / AI nodes retry up to 5 times with exponential backoff. A failed node fails the run; downstream nodes are marked skipped.
- Templates (`{{ input.body.email }}`, `{{ steps.checkLead.body.ok }}`) are resolved recursively before node execution.
- Payloads are clipped before persistence; webhooks are capped at 256KB.

## Quick start

**Prerequisites:** Node 22+ and Docker Desktop.

```bash
git clone https://github.com/Pardhu2329/Relay.git relay
cd relay
npm install
docker compose up -d

cp .env.example .env.local        # Windows: copy .env.example .env.local
npm run keygen                    # paste the 64-char key into ENCRYPTION_KEY
npm run db:setup                  # apply migrations + seed the demo account
npm run dev:all                   # web + worker
```

Open [http://localhost:3000](http://localhost:3000).

- **Seeded demo:** `demo@relay.dev` / `demo1234`
- **No account?** Click **Explore the live guest workspace** on the sign-in page. Guest workspaces are cleaned up after 7 days.
- If you only run `npm run dev`, queued runs will wait forever. Start the worker with `npm run dev:worker` (or use `dev:all`).

### Run scripts

| Command              | Purpose                                        |
| -------------------- | ---------------------------------------------- |
| `npm run dev`        | Next.js dev server                             |
| `npm run dev:worker` | Worker with file watching                      |
| `npm run dev:all`    | Both, labeled `web` / `worker`                 |
| `npm run start:all`  | Production web + worker in one container       |
| `npm run db:setup`   | Migrations + demo seed                         |
| `npm run db:seed`    | Recreate the `demo@relay.dev` workspace        |
| `npm test`           | 36 unit tests                                  |
| `npm run typecheck`  | TypeScript, no emit                            |
| `npm run lint`       | Biome lint + format check                      |
| `npm run build`      | Production build                               |
| `npm run smoke`      | API smoke test (requires web + worker running) |
| `npm run keygen`     | Generate an encryption key                     |

## Environment

| Variable             | Required | Notes                                                           |
| -------------------- | -------- | --------------------------------------------------------------- |
| `DATABASE_URL`       | yes      | `postgres://relay:relay@localhost:5432/relay` for Compose       |
| `APP_URL`            | yes      | Public origin; used by seeded HTTP nodes and demo provisioning  |
| `ENCRYPTION_KEY`     | yes      | 64 hex chars. Rotating it makes existing credentials unreadable |
| `AI_API_KEY`         | no       | Any OpenAI-compatible key; simulated mode without it            |
| `AI_BASE_URL`        | no       | Defaults to `https://api.openai.com/v1`                         |
| `AI_MODEL`           | no       | Defaults to `gpt-4o-mini`                                       |
| `ALLOW_PRIVATE_HTTP` | no       | `true` only for local demos; keep `false` in production         |
| `COOKIE_SECURE`      | no       | Defaults to on in production; set `false` only for plain HTTP   |
| `WORKER_CONCURRENCY` | no       | Worker loops, default `2`                                       |

## Testing

```bash
npm test          # 36 unit tests (graph, templates, executor, retries, SSRF, crypto)
npm run typecheck
npm run lint
npm run build
npm run smoke     # requires the web server + worker to be running
```

The test suites cover DAG validation and ordering, condition branch selection, retry backoff, template resolution, credential encryption, password hashing, SSRF blocking, and payload truncation. `npm run smoke` exercises webhook secrets, credential injection, validation rejection, and template creation against a live worker.

> **Dependency note:** `npm audit --omit=dev` reports **zero production vulnerabilities**. A full audit flags advisories in Vitest 3's dev-only runner (`tinypool`/`@vitest/mocker`). Vitest is pinned to v3 because the project supports Node 22.11; Node 22.12+ allows Vitest 4, which resolves them. The Docker runner prunes dev dependencies.

## Docker

```bash
docker build -t relay .
docker run --rm --env-file .env.local -p 3000:3000 relay
# worker in a second terminal, same image:
docker run --rm --env-file .env.local relay npm run worker
# or run both processes in one container:
docker run --rm --env-file .env.local -p 3000:3000 relay npm run start:all
```

Run `npm run db:migrate` once against the database before starting containers. The Docker image contains both the web app and the worker; the command decides which process starts.

## Deployment

Step-by-step runbooks for Railway and Vercel + Neon live in **[DEPLOYMENT.md](DEPLOYMENT.md)**. No cloud resources are created automatically; the runbook explains secrets, migrations, health checks, and verification.

Relay has two runtime processes. The web app can live on Vercel; the worker needs a long-running host. For the simplest reliable demo, deploy the production web + worker together on Railway (`npm run start:all`) with Railway Postgres.

1. **Postgres** — Neon, Supabase, Railway, or any Postgres 15+. Use the pooled connection string if the provider requires it (`postgres.js` is configured with `prepare: false`).
2. **Migrations** — run `npm run db:migrate` once against the production database. Optionally seed the demo account.
3. **Web** — deploy the repository to Vercel. Set `DATABASE_URL`, `APP_URL`, `ENCRYPTION_KEY`, and optionally AI variables. Websocket-free SSE works on Vercel; keep runs short.
4. **Worker** — deploy the Dockerfile to Railway/Fly/Render, or run `npm run worker` on any small VPS. Override the container command if you want the worker instead of `npm start`. Set the same environment variables and `ALLOW_PRIVATE_HTTP=false`.
5. **Scheduler** — the worker already runs the cron scheduler every 15 seconds. No external cron required. A single worker replica is fine for this project; multiple replicas are safe for queue claims but would duplicate scheduler ticks (the row locks keep it correct, not efficient).

For production, remove or lock down the public demo endpoint, replace the in-memory rate limiter with a shared store, and move the code node to a hard sandbox (see below).

## Security notes

- **Credentials:** AES-256-GCM with a random IV per value; API never returns plaintext. HTTP credentials are injected inside the worker only.
- **Sessions:** 32-byte random tokens; only SHA-256 hashes are stored; httpOnly, SameSite=Lax, secure cookies in production.
- **Webhooks:** optional shared secret compared with constant-time equality; stored separately from the payload.
- **SSRF:** HTTP nodes reject non-HTTP protocols, embedded credentials, private/link-local ranges, and re-check every redirect. Metadata IPs are always blocked.
- **Payloads:** 256KB webhook limit, recursive truncation before JSONB persistence.
- **Rate limits:** auth, demo provisioning, manual runs, webhooks, and credential changes are throttled in memory.

### Known limitations

- The **Code** node uses Node's `vm` with a timeout and no `require`/`process`, but `vm` is not a security boundary. A production version should use isolated-vm or a container/gVisor.
- Rate limiting is per process.
- No email verification, password reset, teams, or row-level security yet. Data is scoped by application-level ownership checks.
- The delay node holds a worker concurrency slot (capped at 60 seconds); a production delayed-job scheduler would re-enqueue instead.
- There is no cancellation or resume-from-failed-node yet.

## Project structure

```text
app/
  (app)/                  authenticated workspace (dashboard, workflows, runs, credentials)
  (builder)/workflows/    full-screen editor route
  api/                    auth, workflows, runs, SSE, webhooks, credentials, demo echo
  architecture/           public engineering write-up
components/
  builder/                canvas, palette, node config, run console
  ui/                     small design system primitives
lib/
  db/                     schema + queries
  engine/                 graph validation, templating, sandbox, executor
  http.ts                 SSRF-guarded HTTP client
  runner.ts               DB-backed run lifecycle
  queue.ts                atomic claim
  scheduler.ts            cron claims + reaper
  encryption / auth / validation
workers/worker.ts         long-running worker pool
scripts/                  migrate, seed, keygen, smoke
tests/                    36 Vitest tests
drizzle/                  checked-in SQL migrations
```

## Resume bullets

Use these as a starting point — adjust the numbers to the work you actually did:

- Built **Relay**, a full-stack workflow automation studio with a drag-and-drop DAG editor, eight typed nodes, and a Postgres-backed execution engine (Next.js 16, React 19, TypeScript, Drizzle).
- Replaced a Redis/BullMQ dependency with an atomic Postgres queue using `FOR UPDATE SKIP LOCKED`, plus a concurrent worker pool, timezone-aware cron scheduler, and stuck-run reaper.
- Designed the execution engine: DAG validation, topological execution, condition branching with skipped-path tracking, recursive template resolution, per-node retries with exponential backoff, and persisted node-level payloads.
- Streamed live execution state over SSE into a run console with per-node status, logs, durations, retry counts, and output inspection; added one-click guest demo provisioning with two weeks of sample history.
- Hardened the system with AES-256-GCM credential encryption, hashed sessions, constant-time webhook secrets, SSRF protection, payload limits, rate limiting, and a 36-test Vitest suite wired into GitHub Actions.

## License

MIT © 2026 Relay contributors. See [LICENSE](LICENSE).
