# Relay — Project Details

This document explains what Relay is, why it exists, where it is useful, how it is built, and how a workflow travels through the system. It is deliberately technical — not a resume summary.

---

## 1. What Relay is

Relay is a self-hosted visual workflow automation studio. A user composes a directed acyclic graph (DAG) of typed steps, gives it a trigger, and the system executes it durably while recording every node-level input, output, attempt, duration, and error.

It is built around one constraint that shapes most of the architecture:

> A workflow is only useful if you can explain what happened when it ran.

That is why the visual builder, the queue, the retries, the credential handling, and the execution trail are all part of the same system rather than separate tools.

---

## 2. The problem being solved

Small teams and individual developers routinely need automation like this:

- When a support message arrives, classify it and route it to the right queue.
- Every 15 minutes, check an API and branch if it returns a 5xx.
- Every weekday morning, collect release activity and summarize it.
- When a lead fills a form, score it and sync it to a CRM.
- When a GitHub webhook fires, enrich the event with an AI summary and notify a channel.

The common first implementation is a pile of scripts:

```text
cron job -> bash script -> curl -> jq -> another script -> Slack webhook
```

That approach has predictable failure modes:

1. **No shared model.** Every integration invents its own data shapes and error handling.
2. **No execution trail.** When something fails at 3am, the evidence is in scattered logs or a lost shell output.
3. **No retry discipline.** A transient 503 becomes a silent missed event.
4. **No visibility for non-authors.** A teammate cannot see what the automation does without reading the script.
5. **Operational overhead.** Adding a queue, worker, scheduler, and dashboard means maintaining a second stack.
6. **Vendor dependence.** Hosted automation platforms are convenient, but execution details can be opaque, and costs grow with task volume.

Relay targets that gap with a deliberate scope: a small, self-hosted studio where the graph, the queue, the run history, and the credentials live in one Postgres database, and where the execution path is inspectable.

It is not trying to replace n8n, Zapier, or Temporal. It is a focused implementation of the core ideas:

- typed graph composition,
- durable execution,
- explicit branching,
- retries,
- low operational surface area,
- and observability as a first-class feature.

---

## 3. Why we are building it

### Product reasons

- **Transparency over magic.** Every run is explainable: which node ran, what input it received, which branch was taken, why a node was skipped, and what attempt failed.
- **Low infrastructure cost.** One Postgres instance is enough for the queue, scheduler state, run data, and event log. There is no Redis, message broker, or separate log store.
- **Self-hosting.** The whole system can run on a small VPS or a free-tier Postgres plus a small worker. That matters for students, indie developers, and small teams.
- **A useful default set of primitives.** HTTP, code, conditions, AI, delays, webhooks, and cron cover a large fraction of internal automation without turning into a general compute platform.
- **AI with an audit trail.** AI steps are normal nodes. Their inputs, outputs, model name, and simulated/live status are recorded like every other step.

### Engineering reasons

The project is also a deliberate exercise in systems engineering:

- implementing a DAG executor with branch semantics,
- building a durable queue on top of relational row locks,
- designing retry and failure semantics,
- streaming live state without a separate event bus,
- handling secrets safely,
- and keeping the whole system understandable enough to defend in a design review.

### Non-goals

Relay is not intended to be:

- an enterprise workflow platform with RBAC, SSO, audit exports, and multi-region execution,
- a high-throughput event bus,
- a general-purpose job runner for arbitrary long-running compute,
- a safe execution environment for hostile user code (see limitations),
- or an AI agent framework. The AI node is one primitive, not the product.

---

## 4. Where it can be used

### 4.1 Internal operations glue

- Route inbound support or sales messages based on payload fields.
- Post formatted alerts when an external service changes state.
- Fan out a webhook to multiple internal endpoints.
- Enrich an event with a summary and write it to a CRM or database.

### 4.2 API and uptime checks

- Poll an endpoint on a schedule.
- Branch on status code, latency, or response body.
- Build an incident payload when the response is unhealthy.
- Keep a per-check run history for post-incident review.

### 4.3 Developer tooling

- Convert GitHub/GitLab webhooks into team notifications.
- Generate release digests from repository or changelog APIs.
- Trigger smoke checks after deployments.
- Normalize and forward CI events.

### 4.4 AI-assisted workflows

- Classify inbound text and route it.
- Summarize a payload before sending it to a human.
- Draft a first response for review.
- Use any OpenAI-compatible provider, including a local Ollama endpoint.

### 4.5 Learning and demonstration

- Teach DAG execution, queue claims, retries, and SSE with a working system.
- Demonstrate full-stack TypeScript with a real worker process.
- Provide a reusable base for a more specialized internal tool.

### 4.6 Where it is not a good fit yet

- High-volume multi-tenant automation with strict isolation requirements.
- Regulated workloads that need audit retention policies and fine-grained RBAC.
- Jobs that need to run for hours or survive worker restarts mid-node.
- Arbitrary untrusted code execution without a stronger sandbox.
- Exactly-once delivery. The current model is at-least-once for triggers and can duplicate side effects if a sender retries a webhook or an HTTP node is retried after a partially successful request. Idempotency keys are a next step.

---

## 5. Product modules

### 5.1 User-facing modules

| Module            | Location                                                      | Responsibility                                                                    |
| ----------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Landing page      | `app/page.tsx`                                                | Product explanation, architecture preview, demo entry point                       |
| Auth screens      | `app/login`, `app/signup`, `components/auth-form.tsx`         | Sign-in, sign-up, guest demo access                                               |
| App shell         | `components/app-shell.tsx`                                    | Sidebar navigation, mobile drawer, user menu                                      |
| Dashboard         | `app/(app)/dashboard/page.tsx`                                | Workspace stats, run volume, run mix, recent runs, active workflows               |
| Workflow library  | `app/(app)/workflows`, `components/workflows/*`               | Search, filter, run, activate/pause, delete, create from templates                |
| Workflow builder  | `app/(builder)/workflows/[id]`, `components/builder/*`        | Full-screen canvas, node palette, configuration, save/run lifecycle, live console |
| Runs list         | `app/(app)/runs/page.tsx`                                     | Filterable execution history with pagination                                      |
| Run detail        | `app/(app)/runs/[id]/page.tsx`                                | Node timeline, payload inspection, event log, retry                               |
| Credentials       | `app/(app)/credentials`, `components/credentials-manager.tsx` | Encrypted auth values for HTTP nodes                                              |
| Architecture page | `app/architecture/page.tsx`                                   | Public engineering write-up and trade-offs                                        |

### 5.2 API modules

| Route group               | Responsibility                                                                |
| ------------------------- | ----------------------------------------------------------------------------- |
| `/api/auth/*`             | Sign-up, login, logout, current session, guest demo provisioning              |
| `/api/workflows`          | List/create workflows, validate templates                                     |
| `/api/workflows/[id]`     | Read/update/delete, status changes, graph validation, trigger synchronization |
| `/api/workflows/[id]/run` | Manual run enqueue                                                            |
| `/api/runs/[id]`          | Run detail for the client                                                     |
| `/api/runs/[id]/events`   | SSE stream of persisted run events                                            |
| `/api/runs/[id]/retry`    | New run with the previous input                                               |
| `/api/credentials`        | Write-only credential management                                              |
| `/api/webhooks/[token]`   | Public trigger endpoint with optional shared secret                           |
| `/api/demo/echo`          | Deterministic demo target used by seeded workflows                            |

### 5.3 Domain modules

| Module             | Location                    | Responsibility                                                                         |
| ------------------ | --------------------------- | -------------------------------------------------------------------------------------- |
| Graph validation   | `lib/engine/graph.ts`       | One trigger, no cycles, reachability, branch-handle rules, topological order           |
| Templating         | `lib/engine/interpolate.ts` | `{{ input.* }}`, `{{ trigger.* }}`, `{{ steps.* }}` resolution and step-key generation |
| Executor           | `lib/engine/execute.ts`     | Topological execution, active-edge tracking, branch skipping, retries, callbacks       |
| Node runners       | `lib/engine/nodes.ts`       | HTTP, transform, condition, AI, delay, trigger behavior                                |
| Sandbox            | `lib/engine/sandbox.ts`     | `node:vm` transforms and condition evaluation with timeouts                            |
| Workflow templates | `lib/templates.ts`          | Blank, API health, support triage, release digest, lead router                         |
| HTTP client        | `lib/http.ts`               | Timeouts, redirects, response parsing, SSRF checks                                     |
| AI client          | `lib/ai.ts`                 | OpenAI-compatible calls plus explicit simulated mode                                   |
| Credentials        | `lib/credentials.ts`        | Ownership-scoped decryption and auth-header construction                               |
| Run lifecycle      | `lib/runner.ts`             | Persists node runs/events and the final run state                                      |
| Queue              | `lib/queue.ts`              | Enqueue and atomic claim                                                               |
| Scheduler          | `lib/scheduler.ts`          | Due-cron claims, next-run advancement, stale-run reaper                                |
| Demo data          | `lib/demo-data.ts`          | Seeded demo account and guest workspace provisioning                                   |

### 5.4 Infrastructure modules

| Module              | Responsibility                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `lib/db/schema.ts`  | Drizzle schema for users, sessions, workflows, schedules, credentials, runs, node runs, run events |
| `lib/db/queries.ts` | Dashboard aggregation, run filters, detail queries, ownership joins                                |
| `lib/db/index.ts`   | Postgres client and Drizzle instance                                                               |
| `lib/auth.ts`       | Session creation, hashed-token lookup, cookie options                                              |
| `lib/crypto.ts`     | AES-256-GCM encryption, hashing, random tokens, constant-time comparison                           |
| `lib/password.ts`   | scrypt password hashing and verification                                                           |
| `lib/rate-limit.ts` | Process-local fixed-window limits                                                                  |
| `lib/truncate.ts`   | Recursive JSON clipping for safe persistence                                                       |
| `workers/worker.ts` | Long-running worker pool, scheduler loop, reaper loop                                              |

### 5.5 Tooling and verification

| Module                              | Purpose                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `tests/`                            | 36 Vitest tests across graph, templating, executor, security, and truncation            |
| `scripts/migrate.ts`                | Applies checked-in SQL migrations                                                       |
| `scripts/seed.ts`                   | Recreates the seeded demo workspace                                                     |
| `scripts/api-check.mjs`             | End-to-end smoke test for auth, webhook secrets, credentials, validation, and templates |
| `drizzle/`                          | Generated SQL migration and metadata, committed for reproducibility                     |
| `.github/workflows/ci.yml`          | Lint, typecheck, tests, migrations + seed, production build                             |
| `Dockerfile` / `docker-compose.yml` | Web/worker image and local Postgres                                                     |
| `biome.json`                        | Lint/format configuration                                                               |

---

## 6. Programming languages and why

### TypeScript — primary language

Used for the Next.js app, React components, API routes, the execution engine, the worker, scripts, and tests.

Why:

- **Shared contracts.** The workflow graph type is used by the builder, API validation, engine, worker, and tests. A type change surfaces at compile time across all of them.
- **Safe JSON boundaries.** Workflow graphs and run payloads are untrusted input. TypeScript plus Zod makes the boundary explicit.
- **One runtime.** The web process and the worker both run on Node. The worker can import the same engine and database modules as the web app.
- **React ecosystem.** React Flow and the UI need TypeScript-friendly component composition.
- **Maintainability.** Discriminated unions for node types and run statuses make illegal states harder to represent.

### SQL — persistence and queue semantics

Used in migrations, Drizzle queries, and the atomic queue claim.

Why:

- The queue depends on precise Postgres semantics: row locks, `SKIP LOCKED`, transactions, indexes, and cascading deletes.
- The schema is part of the product. Constraints, unique indexes, and foreign keys prevent entire classes of bugs before application code runs.
- Aggregations for the dashboard are cheaper and simpler in SQL than in JavaScript.

### JavaScript — user-authored automation logic

The Code node and condition expressions execute JavaScript inside a `node:vm` context.

Why:

- It is familiar to the target user and requires no separate parser or DSL.
- It supports practical transformations without adding a new language runtime.
- Conditions can read the incoming payload directly: `input.score >= 70`.

Important: this is user code, not application code. It runs with a timeout, no `require`, and no `process`, but `vm` is not a security boundary. A production system should isolate it in a separate process/container.

### CSS — interface

Tailwind CSS 4 with a small set of custom design tokens and component classes.

Why:

- Fast iteration on a dense product UI.
- Consistent spacing, colors, and states without a heavy component library.
- The design system is explicit in `app/globals.css`, so the visual language is understandable and themeable.

### YAML / Dockerfile / Markdown — delivery and documentation

- **YAML:** GitHub Actions CI and Docker Compose.
- **Dockerfile:** reproducible web/worker image.
- **Markdown:** README, architecture notes, and this document.

### Why not Python, Java, or Go?

- The product is a React/Next.js application with a worker that shares the same domain code. Adding a second language would duplicate the graph types, validation, and execution semantics.
- The AI capability is an HTTP integration, not model training. Python's ML ecosystem is not needed for this scope.
- If a future feature needs heavy model inference, a Python service can be added behind the same HTTP node or a dedicated node type.

### Data formats

- **JSONB** for workflow graphs, run payloads, node payloads, and event data.
- **JSON** at API and webhook boundaries.
- **Cron expressions** as user input, parsed with `cron-parser` and explained with `cronstrue`.

---

## 7. System architecture

```mermaid
flowchart LR
  B[Browser<br/>React Flow builder + run console] -->|REST| W[Next.js route handlers]
  W -->|SQL| P[(Postgres 17)]
  P -->|claim queued runs| K[Worker pool]
  K -->|node results + events| P
  K -->|HTTP / AI requests| X[External APIs]
  P -->|run events| S[SSE endpoint]
  S -->|stream| B
  T[Scheduler loop] -->|due schedules| P
  R[Reaper loop] -->|stuck runs| P
```

There are two runtime processes:

1. **Web process** — auth, UI, graph validation, queue insertion, SSE, webhook ingestion, demo provisioning.
2. **Worker process** — queue claim, execution, scheduling, retries, reaping.

They communicate only through Postgres. That boundary is deliberate: a web deploy cannot accidentally run a long workflow, and a worker crash does not take down the UI.

---

## 8. Data model

| Table         | Purpose               | Important details                                                |
| ------------- | --------------------- | ---------------------------------------------------------------- |
| `users`       | Account records       | Unique email, scrypt password hash                               |
| `sessions`    | Login sessions        | Token is hashed with SHA-256 before storage; 30-day expiry       |
| `workflows`   | Graph and metadata    | Graph stored as JSONB; unique webhook token; draft/active/paused |
| `schedules`   | Cron state            | One per scheduled workflow; `(enabled, next_run_at)` indexed     |
| `credentials` | Encrypted auth values | AES-256-GCM ciphertext only; scoped by user                      |
| `runs`        | Execution envelope    | Status, trigger, input/output, error, duration, timestamps       |
| `node_runs`   | Per-node state        | Unique `(run_id, node_id)`, attempt, payloads, timing            |
| `run_events`  | Append-only telemetry | Bigserial cursor used by SSE                                     |

### Relationships

- A user owns workflows and credentials.
- A workflow owns schedules and runs.
- A run owns node runs and events.
- Deleting a workflow cascades to schedules, runs, node runs, and events.
- Deleting a user cascades to all owned data.
- Credentials are user-scoped, not workflow-scoped, so they can be reused by multiple HTTP nodes.

### Why JSONB for the graph?

The graph shape is user-authored and changes frequently. Normalizing nodes and edges into relational tables would add joins and migration overhead for little benefit. The trade-off is that the database cannot enforce graph invariants, so the same validator is applied at save time and again before execution.

---

## 9. End-to-end workflow

### 9.1 Authoring and saving

1. The user opens a workflow in the full-screen builder.
2. The client loads the workflow graph and maps it to React Flow nodes and edges.
3. The palette adds typed nodes. Connection rules prevent:
   - self-connections,
   - connections into a trigger,
   - duplicate edges,
   - cycles,
   - and condition edges without a true/false handle.
4. On save, the client serializes React Flow state back into the canonical graph shape.
5. `PATCH /api/workflows/:id` validates with Zod and the shared graph validator.
6. The API ensures a webhook token exists if the graph has a webhook trigger.
7. The API synchronizes the schedule row: cron expression, timezone, next run, and enabled state.
8. The graph and trigger metadata are committed.
9. On activation, webhooks and schedules become live. Drafts can still be run manually but never fire automatically.

### 9.2 Starting a run

There are three user-facing paths into the same queue:

#### Manual

- The builder’s Run button saves any pending edits and calls `POST /api/workflows/:id/run`.
- The route validates ownership and enqueues a run with `trigger = manual`.
- Manual test payloads are passed as the trigger input and are not persisted into the graph.

#### Webhook

- An active workflow exposes `POST /api/webhooks/:token`.
- If a shared secret is configured, the caller must send it in `x-relay-secret`; comparison is constant-time.
- The route caps the body at 256KB, parses JSON when appropriate, and stores a sanitized input:
  - body,
  - selected headers,
  - query string,
  - receive timestamp.
- It enqueues a run with `trigger = webhook`.

#### Schedule

- A worker loop ticks every 15 seconds.
- It selects due schedules with `FOR UPDATE SKIP LOCKED` inside a transaction.
- For each due schedule:
  - it computes the next occurrence in the configured timezone,
  - advances `next_run_at` so the same window is not fired twice,
  - creates a queued run with `trigger = schedule`.
- If the service was down, it enqueues at most one run for the overdue schedule and advances to the next future occurrence instead of replaying a backlog.
- Only active workflows with schedules are considered.

All paths write to `runs` with `status = queued`. They do not execute inline.

### 9.3 Claiming a run

Workers continuously call the queue:

```sql
UPDATE runs
SET status = 'running', started_at = now()
WHERE id = (
  SELECT id
  FROM runs
  WHERE status = 'queued'
  ORDER BY created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, workflow_id;
```

Postgres guarantees that two workers cannot claim the same row. Workers can run with configurable concurrency; the default is two loops in one process.

### 9.4 Execution

1. The runner loads the run and its workflow.
2. It creates one `node_runs` row per graph node with status `pending`.
3. It emits `run.started`.
4. The graph validator runs again. A graph that was mutated outside the API or became invalid is rejected here.
5. Nodes execute in topological order.
6. The trigger node receives the run input.
7. For every other node:
   - active incoming edges are collected;
   - if none are active, the node is marked `skipped`;
   - if one is active, its source output becomes the input;
   - if several are active (merge), outputs are combined under source names.
8. Templates are resolved recursively against `input`, `trigger`, `steps`, `nodes`, `run`, and `now`.
9. Node execution runs with retry semantics where applicable.
10. The node output is stored and outgoing edges are activated.
11. A condition node evaluates its expression and activates only the matching true or false edge.
12. When all reachable nodes finish, the run is marked `success` and the last node output is stored as the run output.
13. If a node exhausts its retries, the node is marked `failed`, the run is marked `failed`, and all remaining nodes are marked `skipped`.

### 9.5 Telemetry and live UI

- Each state transition is written to `run_events` with a type, level, message, data, and timestamp.
- `GET /api/runs/:id/events` streams events over SSE by polling the table with an ID cursor. It sends heartbeats and closes when the run reaches a terminal status.
- The builder’s run console:
  - appends log lines,
  - updates node badges on `node.started`, `node.succeeded`, and `node.failed`,
  - finalizes from the terminal event or `done` frame,
  - falls back to a 4-second detail poll if the stream drops.
- The run detail page uses server-rendered data and auto-refreshes while the run is active.

### 9.6 Retries and failure semantics

- HTTP and AI nodes support retries. Defaults: 3 attempts for HTTP, 2 for AI; capped at 5.
- Backoff is exponential: 200ms, 400ms, 800ms, up to 2 seconds per wait.
- Each attempt is reflected on `node_runs.attempt`.
- A failed node records the error message; downstream nodes are marked skipped.
- A reaper marks runs stuck in `running` for more than 15 minutes as failed.
- The `vm` timeout (2s for code, 1s for conditions) and HTTP timeouts (1–60s) bound most node execution.

### 9.7 Credentials

1. A user creates a credential: bearer token, basic auth, or API key header.
2. The API encrypts the value with AES-256-GCM and stores only ciphertext plus IV/tag.
3. The API never returns the secret.
4. An HTTP node references the credential ID.
5. At execution time, the worker loads the credential by ID and user ID, decrypts it, and injects the appropriate headers.
6. If the credential was deleted, the node fails with a clear message rather than sending an incomplete request.

### 9.8 AI flow

- The AI node builds a system prompt and a templated user prompt.
- It calls an OpenAI-compatible `/chat/completions` endpoint with a 45-second timeout.
- The response is stored as `{ text, model, simulated, usage? }`.
- If no API key is configured, the node returns a deterministic simulated response and marks `simulated: true`.
- The UI labels simulated mode explicitly. This keeps demos honest and avoids requiring a paid key to inspect the flow.

### 9.9 Demo provisioning

- The seeded demo account contains four workflows and 14 days of synthetic runs.
- The guest demo creates a new user and provisions four workflows with 10 days of lower-density history.
- Synthetic runs include node-level records and events so the UI is populated immediately.
- Guest accounts older than seven days are deleted on the next demo provisioning request.
- Demo provisioning is rate-limited.

---

## 10. Node types and semantics

| Node             | Input              | Output                                           | Notes                                     |
| ---------------- | ------------------ | ------------------------------------------------ | ----------------------------------------- |
| Manual trigger   | Test payload       | Same payload                                     | Never fires automatically                 |
| Webhook trigger  | Sanitized request  | `{ body, headers, query, receivedAt }`           | Active workflows only; optional secret    |
| Schedule trigger | Scheduled metadata | `{ scheduledAt, cron, timezone, workflow }`      | Timezone-aware                            |
| HTTP request     | Any payload        | `{ status, ok, url, headers, body, durationMs }` | SSRF guard, timeout, retries, credentials |
| Code             | Any payload        | Whatever the snippet returns                     | `vm`, 2s timeout, no `require`/`process`  |
| Condition        | Any payload        | Input passes through; metadata records branch    | Activates true or false; 1s timeout       |
| AI               | Any payload        | `{ text, model, simulated }`                     | OpenAI-compatible; retries                |
| Wait             | Any payload        | Input passes through; metadata records wait      | Max 60s; occupies a worker slot           |

A workflow has exactly one trigger. Nodes are reachable from that trigger; disconnected nodes are rejected.

---

## 11. Key engineering decisions and trade-offs

### 11.1 Postgres as the queue

**Why:** It removes an entire infrastructure component, keeps run state and queue state transactionally consistent, and makes testing and deployment simpler.

**Cost:** Polling adds up to ~800ms latency. Throughput is bounded by Postgres and worker concurrency. Very high volumes would benefit from `LISTEN/NOTIFY`, partitioning, or a dedicated broker.

**Why not Redis/BullMQ:** The project’s differentiator is low operational surface area. Adding Redis would improve throughput but weaken the “one dependency” story and add an extra failure mode for a small-team tool.

### 11.2 Graph as JSONB plus application-level validation

**Why:** The graph is user-authored, changes often, and is read as a whole by the executor. JSONB avoids a complex normalized representation and keeps node configuration flexible.

**Cost:** Postgres cannot enforce graph invariants. The shared validator is therefore mandatory at both save and execution boundaries.

### 11.3 Separate worker process

**Why:** Execution can be slow (HTTP timeouts, retries, waits, AI calls). Running it in the web request path would break request timeouts and make deployments fragile.

**Cost:** Two processes to deploy and monitor. The README documents deploying the same image twice with different commands.

### 11.4 SSE instead of WebSockets

**Why:** Execution updates are server-to-client only. SSE is simpler to operate, works over plain HTTP, reconnects automatically, and avoids a bidirectional protocol for a one-way stream.

**Cost:** The stream endpoint polls Postgres for new events. This is acceptable for short-lived runs; a high-volume system would use `LISTEN/NOTIFY` or a dedicated event stream.

### 11.5 Retry at the node level

**Why:** A transient HTTP failure should not require rerunning already-successful nodes. Per-node attempts give clearer diagnostics and cheaper recovery.

**Cost:** Nodes must be reasonably idempotent. There is no deduplication key yet, so a retried webhook or HTTP side effect can happen more than once.

### 11.6 Code execution in `node:vm`

**Why:** It is built into Node, has a timeout, and is enough for trusted user-authored transformations in a portfolio/small-team context.

**Cost:** It is not a security boundary. A production version should use isolated-vm, a separate process, gVisor, or Firecracker.

### 11.7 In-memory rate limiting

**Why:** Zero dependencies and sufficient for a single web process.

**Cost:** It does not work across replicas. A production deployment should move the counters to Postgres or Redis.

### 11.8 Single scheduler

**Why:** A single worker process can own scheduling. Row locks keep claims correct even if multiple schedulers exist.

**Cost:** Multiple worker replicas would each run a scheduler tick (safe but redundant). A production version would add leader election or a dedicated scheduler process.

---

## 12. Security model

| Area            | Implementation                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Passwords       | scrypt with per-password salt, N=16384, r=8, p=1                                                                                |
| Sessions        | 32-byte random token; SHA-256 stored; 30-day expiry; httpOnly, SameSite=Lax                                                     |
| Credentials     | AES-256-GCM, random 12-byte IV, auth tag, key from `ENCRYPTION_KEY`                                                             |
| Webhook secrets | Optional shared secret, constant-time comparison                                                                                |
| SSRF            | Protocol allowlist, embedded-credential rejection, private/link-local/metadata blocking, DNS resolution, redirect re-validation |
| Payloads        | 256KB webhook cap, recursive truncation, 1MB HTTP response cap                                                                  |
| Ownership       | Every workflow/run/credential query is scoped by user ID                                                                        |
| Rate limits     | Auth, demo, manual runs, webhooks, credentials                                                                                  |
| Code isolation  | `vm` timeout and restricted globals; documented as insufficient for hostile code                                                |
| Secrets in logs | Webhook secret is not stored in the payload; credentials never reach the client                                                 |

`ALLOW_PRIVATE_HTTP=true` exists for local development so seeded workflows can call `localhost:3000`. It must remain `false` in production.

---

## 13. Operating envelope

| Limit                    | Value               |
| ------------------------ | ------------------- |
| Workflows per user       | 40                  |
| Nodes per workflow       | 80                  |
| Edges per workflow       | 200                 |
| Webhook payload          | 256KB               |
| HTTP response stored     | 1MB                 |
| HTTP timeout             | 1–60s (default 10s) |
| AI timeout               | 45s                 |
| Code / condition timeout | 2s / 1s             |
| Retry attempts           | 1–5                 |
| Delay                    | 0–60s               |
| Worker concurrency       | 1–8 (default 2)     |
| Scheduler tick           | 15s                 |
| Stuck-run reaper         | 15 minutes          |
| Session lifetime         | 30 days             |
| Guest demo retention     | 7 days              |

---

## 14. Testing and verification

### Automated tests

- **Graph validation:** one trigger, no cycles, reachability, branch handles, cron validation, every shipped template.
- **Templating:** nested paths, array indexes, raw values, embedded interpolation, step-key generation, upstream discovery.
- **Executor:** linear flow, branch selection, skipped paths, step-to-step templating, retry backoff, exhausted retries, HTTP failure handling.
- **Security:** AES-GCM round trips, non-deterministic ciphertext, constant-time comparison, scrypt verification, SSRF ranges and URL rules.
- **Truncation:** string/array limits, circular structures, dates, errors.

### Manual / end-to-end checks

`npm run smoke` exercises:

- login and cookie issuing,
- credential creation and deletion,
- webhook secret rejection/acceptance,
- credential header injection into a real HTTP node,
- condition branch selection,
- invalid graph rejection,
- template creation/deletion,
- restoration of the demo workflow.

The production build and Docker image have both been verified.

### CI

GitHub Actions runs:

1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm test`
5. migrations + demo seed against a Postgres service
6. `npm run build`

---

## 15. Current limitations and production gaps

These are intentional known boundaries, not hidden defects:

- **No hard sandbox for user code.** `vm` is a timeout/isolation convenience, not a security boundary.
- **No exactly-once webhook semantics.** Retries or sender retries can duplicate side effects.
- **No run cancellation or resume-from-failed-node.**
- **No dead-letter queue or automatic alerting** when a run repeatedly fails.
- **No teams, roles, SSO, or Postgres RLS.** Ownership is enforced in application queries.
- **No password reset or email verification.**
- **No artifact/event retention policy.** `run_events` grows with usage.
- **No idempotency keys** for HTTP requests or webhooks.
- **Delay occupies a worker slot.**
- **Rate limiting is per process.**
- **Scheduler is not leader-elected.**
- **SSE uses table polling** rather than database notifications.
- **No fine-grained per-node permissions or secret scoping.**
- **No OpenTelemetry or metrics endpoint yet.**

---

## 16. Next engineering steps

In rough priority order:

1. **Idempotency keys** for webhook triggers and HTTP nodes.
2. **Run cancellation and resume** with a persisted execution cursor.
3. **Dead-letter queue + alerting** for repeated failures.
4. **Hardened code execution** via isolated-vm or a separate sandbox process.
5. **Postgres LISTEN/NOTIFY for SSE** to remove polling.
6. **Workspaces, roles, and RLS** for real multi-tenant use.
7. **Retention policies** for runs, events, and payloads.
8. **OpenTelemetry spans** per node.
9. **Playwright E2E tests** for builder, run console, and webhook flows.
10. **Deployment hardening:** secret manager, WAF/rate limiting at the edge, backups, and migration rollout strategy.

---

## 17. How to demonstrate it

A concise demo path:

1. Sign in with `demo@relay.dev` / `demo1234`.
2. Open **API health watchdog**. It has a schedule, an HTTP check, and a condition.
3. Run it manually. Watch the live console move through the nodes.
4. Open the run detail. Expand the condition and the skipped branch. Show the stored input/output per node.
5. Open **Support inbox triage**. Show the webhook trigger, true/false branch, AI draft, and CRM sync.
6. Open **Credentials**. Create a bearer token; explain that the value is encrypted before storage and only decrypted in the worker.
7. Open `/architecture` and walk through the queue claim, executor, and security trade-offs.

---

## 18. Glossary

- **Graph** — the workflow definition: nodes, edges, positions, and configuration.
- **Trigger** — the start of a workflow. Exactly one per graph.
- **Run** — one execution envelope with input, output, status, duration, and error.
- **Node run** — the persisted state of one node within a run.
- **Run event** — an append-only telemetry record streamed to the UI.
- **Claim** — the atomic transition from `queued` to `running` by a worker.
- **Skipped node** — a node whose branch was not taken or whose upstream failed.
- **Template** — a `{{ ... }}` reference resolved before node execution.
- **Step key** — a camelCase name derived from a node name for use in `steps.*` references.
- **Guest workspace** — a temporary provisioned account for the public demo.

---

## Appendix A — File map and importance

This appendix maps the repository so a reviewer can move from a feature to the exact code that implements it. Importance labels describe **runtime or delivery criticality**, not code quality:

- **Critical** — breaking it breaks execution, authentication, data integrity, or deployment.
- **High** — a core product feature or a primary user flow.
- **Supporting** — UX consistency, developer ergonomics, or presentation.
- **Operational** — build, deployment, CI, onboarding, and documentation.

### A.1 Root, configuration, and delivery

| File | What it does | Why it matters |
| --- | --- | --- |
| `.dockerignore` | Excludes `node_modules`, `.next`, env files, Git metadata, and local artifacts from the Docker build context. | Keeps images smaller and prevents local secrets from being copied into an image. |
| `.editorconfig` | Standardizes indentation, line endings, and final newlines across editors. | Reduces noisy diffs; keeps Markdown and TS consistent for contributors. |
| `.env.example` | Documents required and optional environment variables: DB, app URL, encryption key, AI provider, worker concurrency, cookie security. | The onboarding contract. Missing values cause the most common setup failures. |
| `.gitattributes` | Normalizes text to LF and marks images as binary. | Prevents CRLF churn on Windows and corrupted image diffs. |
| `.github/workflows/ci.yml` | GitHub Actions pipeline: install, lint, typecheck, test, migrate/seed against Postgres, build. | The quality gate that catches regressions before a deploy. |
| `.gitignore` | Ignores dependencies, build output, env files, coverage, artifacts, and local caches. | Prevents secrets and generated files from entering Git history. |
| `.nvmrc` | Pins the intended Node major version. | Reproducible local runtime; matches CI and the Docker image. |
| `biome.json` | Lint and formatting rules, including Next.js/React expectations. | Consistent code style and static checks; wired into CI. |
| `docker-compose.yml` | Local Postgres 17 service with a named volume and healthcheck. | One-command local database; makes the project self-contained. |
| `Dockerfile` | Multi-stage production image: install, build Next.js, prune dev dependencies, default web start. | The deployment artifact. Can run web, worker, or `start:all` via command override. |
| `DEPLOYMENT.md` | Step-by-step Railway all-in-one and Vercel + Neon + Railway worker runbooks. | Turns “it works locally” into a repeatable deployment with secrets, migrations, and verification. |
| `LICENSE` | MIT license for the project. | Sets legal reuse terms; important for a public portfolio repo. |
| `README.md` | Primary project entry: screenshots, features, quick start, scripts, env vars, architecture summary, deployment pointer, resume bullets. | The first file a recruiter or reviewer opens. |
| `PROJECT_DETAILS.md` | Product rationale, use cases, module map, language choices, end-to-end workflow, trade-offs, limitations, and this appendix. | The deep engineering narrative; the file you study before a viva or design review. |
| `VIVA_PREP.md` | Technical and non-technical question bank with answers, demo scripts, and “do not claim” notes. | A rehearsal aid for vivas, interviews, and project presentations. |
| `next.config.ts` | Next.js configuration: externalizes `postgres`, disables `x-powered-by`, disables managed agent docs/dev indicator. | Keeps the server bundle correct and the production output clean. |
| `package.json` | Project metadata, engines, scripts, production and dev dependencies. | Defines how the app is built, tested, started, and deployed. |
| `package-lock.json` | Exact resolved dependency tree. | Deterministic installs in CI and Docker; prevents “works on my machine” drift. |
| `postcss.config.mjs` | Wires Tailwind CSS 4 into the Next.js CSS pipeline. | Required for the design system and all styling to build. |
| `tsconfig.json` | TypeScript strictness, module resolution, JSX, and the `@/*` path alias. | Shared compile-time contract across web, worker, scripts, and tests. |
| `vitest.config.ts` | Test runner configuration and `@/*` alias for tests. | Makes unit tests runnable without a Next.js server. |
| `drizzle.config.ts` | Drizzle Kit configuration: schema location, migration output, database dialect. | Required to generate migrations from the schema. |

### A.2 Database and generated schema

| File | What it does | Why it matters |
| --- | --- | --- |
| `drizzle/0000_init.sql` | Initial SQL migration: users, sessions, workflows, schedules, credentials, runs, node runs, events, indexes, cascades. | The database contract. Without it, the app has no schema. |
| `drizzle/meta/_journal.json` | Tracks applied migration order. | Drizzle uses it to apply migrations in sequence. |
| `drizzle/meta/0000_snapshot.json` | Snapshot of the schema at migration time. | Lets Drizzle generate the next migration accurately. |
| `lib/db/schema.ts` | Drizzle table definitions, column types, indexes, foreign keys, and inferred row types. | The canonical data model; every query and migration depends on it. |
| `lib/db/index.ts` | Creates the Postgres connection pool and Drizzle client; reuses it across hot reloads. | Single source of DB connectivity; `prepare: false` helps with pooled providers. |
| `lib/db/queries.ts` | Read queries: workspace aggregates, dashboard chart data, run lists with filters, run details, latest runs, credentials, workflow pickers. | Keeps SQL/aggregation out of pages and API routes; centralizes ownership joins. |

### A.3 Application pages and layouts

| File | What it does | Why it matters |
| --- | --- | --- |
| `app/layout.tsx` | Root HTML, Geist fonts, metadata, viewport, toaster. | Global shell for every route; controls first paint and notification behavior. |
| `app/globals.css` | Design tokens, Tailwind import, base styles, custom utilities, React Flow overrides, reduced-motion rules. | The visual language and canvas styling; without it the product is unusable. |
| `app/icon.svg` | Favicon/brand mark. | Small polish that makes the project feel finished. |
| `app/page.tsx` | Public landing page: value proposition, product visual, feature grid, workflow story, architecture teaser, CTA. | Converts a visitor into a demo user or reviewer. |
| `app/architecture/page.tsx` | Public engineering notes: lifecycle, engine, queue, data model, security, trade-offs, roadmap. | Shows system understanding beyond screenshots; strong interview material. |
| `app/login/page.tsx` | Server-rendered login page; redirects already-authenticated users. | One of the two public entry points into the workspace. |
| `app/signup/page.tsx` | Server-rendered sign-up page; redirects authenticated users. | Account creation entry point. |
| `app/(app)/layout.tsx` | Auth guard for the workspace plus the `AppShell` layout. | Prevents unauthenticated access to all workspace pages. |
| `app/(app)/dashboard/page.tsx` | Loads workspace stats/chart/recent runs and renders stat cards, chart, run mix, active workflows. | The operational home screen. |
| `app/(app)/workflows/page.tsx` | Loads workflows and renders the searchable/filterable workflow library. | Entry point to the builder and workflow management. |
| `app/(app)/runs/page.tsx` | Server-side run filtering, pagination, and run table. | The audit/history surface; demonstrates query design. |
| `app/(app)/runs/[id]/page.tsx` | Loads a run, node runs, and events; renders timeline, payloads, errors, retry. | The core observability page; answers “what happened?” |
| `app/(app)/credentials/page.tsx` | Loads credential metadata and renders the credentials manager. | Secure auth-value management for HTTP nodes. |
| `app/(builder)/layout.tsx` | Auth-only layout for the full-screen builder; no app sidebar. | Gives the canvas maximum room while still protecting the route. |
| `app/(builder)/workflows/[id]/page.tsx` | Loads workflow, credentials, and latest run; maps them into builder props. | The server-to-client boundary for the editor; controls the initial state of the graph and console. |

### A.4 API routes

| File | What it does | Why it matters |
| --- | --- | --- |
| `app/api/auth/signup/route.ts` | Validates name/email/password, checks duplicates, hashes password, creates user and starter workflow, issues session. | Account creation; the first write path. |
| `app/api/auth/login/route.ts` | Looks up user, verifies scrypt hash, creates session, sets cookie. | Authentication boundary and brute-force target (rate-limited). |
| `app/api/auth/logout/route.ts` | Deletes the session row and clears the cookie. | Proper session termination. |
| `app/api/auth/me/route.ts` | Returns the current session user or 401. | Client/session probe and API completeness. |
| `app/api/auth/demo/route.ts` | Rate-limited guest provisioning: creates a user, sample workflows/runs/schedules, session, returns redirect. | The zero-friction recruiter demo. |
| `app/api/health/route.ts` | Runs `select 1` and returns 200/503 with service/database status. | Deployment health check; catches DB misconfiguration immediately. |
| `app/api/workflows/route.ts` | Lists workflows; creates from a template with name/description, workflow limit, webhook-token check, schedule sync. | New workflow entry point. |
| `app/api/workflows/[id]/route.ts` | Reads, updates, or deletes one owned workflow; validates graph, normalizes webhook token, syncs schedule, handles status changes. | The most important mutation route: graph + trigger consistency. |
| `app/api/workflows/[id]/run/route.ts` | Validates ownership and manual input, enqueues a run. | Manual execution path; deliberately does not execute inline. |
| `app/api/runs/[id]/route.ts` | Returns run, node runs, and events for the authenticated owner. | Feeds the builder’s final-state refresh and client views. |
| `app/api/runs/[id]/events/route.ts` | SSE stream: polls `run_events` by cursor, sends logs/heartbeats, closes on terminal state. | Real-time execution visibility. |
| `app/api/runs/[id]/retry/route.ts` | Enqueues a new run with the previous input; rejects in-flight runs. | Recovery without rebuilding the payload. |
| `app/api/credentials/route.ts` | Lists metadata; creates encrypted bearer/basic/API-key credentials; never returns secrets. | Secure integration credentials. |
| `app/api/credentials/[id]/route.ts` | Deletes an owned credential. | Lifecycle management; prevents stale secrets. |
| `app/api/webhooks/[token]/route.ts` | Public webhook ingestion: active-workflow lookup, optional secret, payload cap/parsing, header/query capture, enqueue. | External trigger boundary; needs careful security and size limits. |
| `app/api/demo/echo/route.ts` | Deterministic echo endpoint with `?fail=1` and optional delay; reports whether auth was present. | Lets sample workflows run offline and makes credential injection testable. |

### A.5 Components

| File | What it does | Why it matters |
| --- | --- | --- |
| `components/app-shell.tsx` | Sidebar, mobile drawer, active navigation, user card, logout, new-workflow CTA. | Workspace navigation and account context. |
| `components/auth-form.tsx` | Client login/sign-up form: validation, show/hide password, error states, demo button. | Primary auth UX. |
| `components/auth-shell.tsx` | Split auth layout with product visual and quote. | Keeps auth pages visually consistent with the landing page. |
| `components/demo-button.tsx` | Creates a guest workspace, shows loading/error toasts, redirects to dashboard. | One-click demo conversion. |
| `components/logo.tsx` | Brand mark and wordmark. | Identity/polish. |
| `components/site-nav.tsx` | Public sticky nav and mobile menu. | Landing/architecture navigation. |
| `components/site-footer.tsx` | Public footer with product/engineering/stack links. | Completes the public pages. |
| `components/page-header.tsx` | Consistent page title, eyebrow, description, and actions. | Visual consistency across workspace pages. |
| `components/stat-card.tsx` | Dashboard metric card. | Reusable overview UI. |
| `components/runs-chart.tsx` | 14-day success/failure bar chart with tooltips and legend. | Makes run volume legible at a glance. |
| `components/run-mix.tsx` | 14-day donut, success/failure/in-flight counts, reliability stats. | Complements the volume chart; shows reliability. |
| `components/run-rows.tsx` | Responsive recent-runs list with status, workflow, trigger, duration, time. | Shared run-table presentation. |
| `components/run-actions.tsx` | Live auto-refresh, queued-worker hint, retry button. | Keeps active runs understandable and recoverable. |
| `components/empty-state.tsx` | Consistent empty/error state with optional action. | Prevents dead-end screens. |
| `components/json-view.tsx` | Pretty JSON/string viewer with copy and height cap. | Payload inspection without a separate JSON tool. |
| `components/architecture-diagram.tsx` | Visual four-layer architecture summary. | Explains the system without reading code. |
| `components/credentials-manager.tsx` | Credential list, create modal with type-specific fields, delete confirmation, encryption notes. | Secure credential UX; values are write-only. |
| `components/node-icon.tsx` | Maps node types to Lucide icons. | Consistent identity for nodes across builder/dashboard/runs. |
| `components/status-badge.tsx` | Workflow, run, node, and trigger badges with consistent colors/dots. | Status semantics must be consistent everywhere. |
| `components/landing/hero-canvas.tsx` | Static product mock with branching nodes, run chip, retry chip. | The visual hook on the landing page. |
| `components/builder/builder.tsx` | Builder orchestrator: React Flow state, node/edge edits, validation, save, run, SSE subscription, finalize, modals, mobile panels, panel collapse. | The most complex client component; the core authoring experience. |
| `components/builder/flow-node.tsx` | Custom canvas node: icon, name, summary, status, handles, condition true/false outputs. | Visual graph semantics; branch handles must be correct. |
| `components/builder/node-palette.tsx` | Grouped node list, drag/drop, click-to-add, one-trigger enforcement. | How users construct graphs. |
| `components/builder/node-config.tsx` | Type-specific forms: webhook URL/secret, cron/timezone, HTTP method/URL/headers/body/credential/retry, code, condition, AI prompt, delay. | The main configuration surface; bad defaults here break workflows. |
| `components/builder/builder-settings.tsx` | Workflow description, status, validation summary, execution-model explanation, delete. | Editing workflow-level properties without a selected node. |
| `components/builder/run-console.tsx` | Run status, step list, live logs, output tab, queued hint, details link. | The visible payoff of the execution engine. |
| `components/builder/types.ts` | Serialized builder/run/credential types. | Keeps server-to-client props explicit. |
| `components/workflows/workflows-view.tsx` | Workflow grid, search, status filters, stats, create dialog state. | Library interaction and discovery. |
| `components/workflows/new-workflow-dialog.tsx` | Template picker, name, AI/HTTP notes, creation request. | Converts templates into an editable graph. |
| `components/ui/button.tsx` | Button variants/sizes and shared styling. | Primary interaction primitive. |
| `components/ui/input.tsx` | Styled text input with invalid state. | Form foundation. |
| `components/ui/textarea.tsx` | Styled multiline input. | Prompts, code, JSON, descriptions. |
| `components/ui/select.tsx` | Styled native select with chevron. | Filters and enum-like settings. |
| `components/ui/label.tsx` | Label and field-hint primitives. | Form accessibility/consistency. |
| `components/ui/badge.tsx` | Tone variants for status/metadata labels. | Consistent semantic color. |
| `components/ui/modal.tsx` | Accessible-enough dialog with portal, escape/backdrop close, scroll lock. | Destructive and configuration flows. |
| `components/ui/copy-button.tsx` | Clipboard copy with success state. | Secure token/URL/ID copying. |

### A.6 Domain, security, and data libraries

| File | What it does | Why it matters |
| --- | --- | --- |
| `lib/types.ts` | Shared unions/interfaces for node types, run statuses, graph, HTTP/AI results, dashboard/run shapes. | Compile-time contract across every layer. |
| `lib/nodes.ts` | Node registry, labels/descriptions/colors, default configs, IDs, webhook token generation, summaries. | Single source of truth for node metadata. |
| `lib/cron.ts` | Cron parsing, next-occurrence calculation, timezone validation. | Scheduling correctness and graph validation. |
| `lib/validation.ts` | Zod schemas for auth, workflows, graphs, credentials, manual runs; graph issues are attached as Zod errors. | Prevents malformed or unsafe state at every API boundary. |
| `lib/workflow-service.ts` | Ensures webhook tokens, checks uniqueness, syncs schedule rows and enabled state. | Keeps graph triggers consistent with DB side tables. |
| `lib/templates.ts` | Builds the four sample DAGs plus blank. | Onboarding and demo realism. |
| `lib/auth.ts` | Session creation/destruction, hashed-token lookup, cookie options. | Authentication core; cookie security matters in production. |
| `lib/password.ts` | scrypt hashing and constant-time verification. | Password storage without plaintext or fast hashes. |
| `lib/crypto.ts` | AES-256-GCM encrypt/decrypt, SHA-256, random tokens, constant-time equality. | Credential confidentiality and secret comparison. |
| `lib/api.ts` | `apiError`, client IP extraction, bounded JSON body reader. | Consistent API errors and upload limits. |
| `lib/rate-limit.ts` | Process-local fixed-window counters. | Basic abuse protection; documented as non-distributed. |
| `lib/http.ts` | HTTP client with timeout, redirect cap, response parsing/size cap, SSRF/DNS/private-range checks. | Safe outbound HTTP for user-defined URLs. |
| `lib/ai.ts` | OpenAI-compatible chat completion client plus deterministic simulated output. | AI node without vendor lock-in or a mandatory key. |
| `lib/credentials.ts` | Loads owned encrypted credentials and builds auth headers. | Keeps secrets out of workflow JSON and injects them only in the worker. |
| `lib/queue.ts` | Enqueue and the atomic `FOR UPDATE SKIP LOCKED` claim. | The queue primitive. |
| `lib/scheduler.ts` | Due-schedule locking/advancement and stuck-run reaping. | Reliable cron execution and failure cleanup. |
| `lib/runner.ts` | Loads a run/workflow, creates node rows, wires callbacks, persists node/run/event state, logs. | The bridge between the engine and the database. |
| `lib/truncate.ts` | Recursive JSON clipping, size/depth/array limits, error message caps. | Prevents payload bloat and circular JSON failures. |
| `lib/demo-data.ts` | Demo/guest provisioning, synthetic runs with node/event records, starter workflow, cleanup. | Makes the empty product look and behave like a real workspace. |
| `lib/utils.ts` | `cn`, duration/date/relative-time/percent formatting, initials, greeting. | Shared presentation helpers. |

### A.7 Execution engine

| File | What it does | Why it matters |
| --- | --- | --- |
| `lib/engine/contracts.ts` | Service and node-result interfaces. | Dependency injection for tests and a clean engine boundary. |
| `lib/engine/graph.ts` | Graph validation, reachability, branch-handle rules, cycle detection, topological sort, trigger lookup. | Protects the executor from invalid DAGs; used on save and before execution. |
| `lib/engine/interpolate.ts` | Dot/bracket path resolution, `{{ }}` interpolation, step-key generation, template context, upstream discovery. | Data flow between nodes is the heart of a workflow engine. |
| `lib/engine/sandbox.ts` | `node:vm` code runner and condition evaluator with timeouts and captured logs. | Executes user-authored transforms and conditions. |
| `lib/engine/nodes.ts` | Concrete executors for HTTP, transform, condition, AI, delay, triggers; attempt limits. | Translates node config into side effects/results. |
| `lib/engine/execute.ts` | Topological loop, active-edge tracking, input merging, retries/backoff, callbacks, skipped-path handling. | The core execution algorithm. |

### A.8 Worker, scripts, tests, and assets

| File | What it does | Why it matters |
| --- | --- | --- |
| `workers/worker.ts` | Starts worker loops, scheduler loop, reaper loop, graceful shutdown. | Without it, queued runs never execute and schedules never fire. |
| `scripts/migrate.ts` | Loads env, applies Drizzle migrations, closes the client. | Deployment/setup step. |
| `scripts/seed.ts` | Recreates the seeded demo workspace and prints credentials. | First-run experience and demo data. |
| `scripts/keygen.ts` | Prints a new 32-byte hex encryption key. | Safe production secret setup. |
| `scripts/api-check.mjs` | End-to-end smoke test for auth, webhook secret, credentials, branch behavior, validation, templates, cleanup. | Catches integration failures unit tests cannot see. |
| `tests/graph.test.ts` | Graph validation, cycles, disconnected nodes, triggers, templates, topological order. | Protects DAG integrity. |
| `tests/interpolate.test.ts` | Paths, raw vs embedded templates, step-key collisions, upstream discovery. | Protects data flow between nodes. |
| `tests/execute.test.ts` | Linear execution, branch skipping, HTTP templating, retries/backoff, failure propagation. | Protects the execution algorithm. |
| `tests/security.test.ts` | AES-GCM, hashing, scrypt, SSRF ranges/protocol/credential rules. | Protects the security primitives. |
| `tests/truncate.test.ts` | String/array/depth limits, cycles, dates, errors. | Protects persistence from pathological payloads. |
| `docs/screenshots/*.png` | Portfolio screenshots used by the README. | Presentation assets; not used at runtime. |

### A.9 Generated or ignored files

These are intentionally not tracked:

| Path | Why it exists | Importance |
| --- | --- | --- |
| `.next/` | Next.js development/build output. | Recreated by `npm run dev`/`npm run build`; never edit. |
| `node_modules/` | Installed dependencies. | Recreated by `npm install`; never commit. |
| `.env.local` | Local secrets: DB URL, encryption key, optional AI key. | Must remain private; `.env.example` is the safe template. |
| `tsconfig.tsbuildinfo` | Incremental TypeScript cache. | Safe to delete; regenerated. |
| `artifacts/` | Temporary screenshots/visual-test output from development. | Ignored; not part of the product. |
| `AGENTS.md` | Next.js managed agent instructions (disabled in `next.config.ts`). | Not needed for runtime; can be regenerated by tools if enabled. |

If a reviewer asks “show me where X lives,” use this table to navigate from the user-facing flow to the exact module rather than searching the whole repository.

