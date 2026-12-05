# Viva Prep — Relay

A study guide for explaining Relay to two very different audiences:

1. **A technically educated examiner** — professors, interviewers, senior engineers, architecture reviewers.
2. **A non-technical audience** — family, friends, recruiters without an engineering background, managers, clients.

Answers are intentionally direct. They describe what the code actually does, including the limitations. Do not memorize the wording; understand the reasoning.

## Contents

- [Quick pitches](#quick-pitches)
- [Part 1 — Technical questions](#part-1--technical-questions)
  - [A. Product and architecture](#a-product-and-architecture)
  - [B. Data model](#b-data-model)
  - [C. Queue, scheduler, and concurrency](#c-queue-scheduler-and-concurrency)
  - [D. DAG and execution engine](#d-dag-and-execution-engine)
  - [E. API, auth, and security](#e-api-auth-and-security)
  - [F. Real-time and frontend](#f-real-time-and-frontend)
  - [G. AI and the code sandbox](#g-ai-and-the-code-sandbox)
  - [H. Testing, CI, deployment, and scaling](#h-testing-ci-deployment-and-scaling)
  - [I. Debugging and scenario questions](#i-debugging-and-scenario-questions)
  - [J. Fundamentals they may pivot to](#j-fundamentals-they-may-pivot-to)
- [Part 2 — Non-technical questions](#part-2--non-technical-questions)
- [Part 3 — Honest limitations and “do not claim” list](#part-3--honest-limitations-and-do-not-claim-list)
- [Part 4 — Demo script](#part-4--demo-script)
- [Part 5 — Answering when you do not know](#part-5--answering-when-you-do-not-know)
- [Part 6 — One-paragraph summary](#part-6--one-paragraph-summary)

---

## Quick pitches

### 30-second pitch

> Relay is a self-hosted visual workflow automation studio. You connect typed steps such as a webhook, an HTTP request, a condition, and an AI call, then run the workflow durably. A Postgres-backed worker executes it, retries failed steps, follows one branch or the other, and streams every node transition to a live console. The execution trail is persisted, so you can explain exactly what happened.

### 2-minute pitch

> Most internal automation starts as a collection of cron scripts and webhook handlers. They work until something fails at 3am, and then there is no shared model, no retry policy, and no evidence trail.
>
> Relay turns that glue work into a visual DAG. The user composes typed nodes: manual, webhook, or schedule triggers; HTTP, code, condition, AI, and wait actions. On save, the graph is validated: exactly one trigger, no cycles, no disconnected nodes, and valid branch handles.
>
> A run is never executed inside the web request. It is written to a Postgres queue. A worker claims it atomically with `FOR UPDATE SKIP LOCKED`, creates a node-run row for each node, and executes in topological order. Conditions activate only one outgoing edge; untaken nodes are recorded as skipped. HTTP and AI nodes retry with exponential backoff, and every attempt and payload is persisted.
>
> The browser sees the run through Server-Sent Events. A run console and a run-detail page show per-node status, duration, input, output, and errors. User credentials are encrypted with AES-256-GCM and injected only inside the worker.
>
> The project is deliberately small: one Postgres database, one Next.js web process, one worker process. The deployment runbook supports Railway all-in-one or Vercel plus Neon plus a Railway worker.

---

## Part 1 — Technical questions

### A. Product and architecture

**Q1. What is Relay in one sentence?**
A self-hosted visual workflow automation studio with a PostgreSQL-backed execution engine, retries, branching, and a persisted live run trail.

**Q2. Why did you build this instead of another CRUD or AI demo?**
The interesting engineering is in durable execution: atomic queue claims, DAG validation, branch semantics, retries, telemetry, and secrets. A CRUD app would not exercise those. It is also a real tool for small teams, not a fake product around an AI prompt.

**Q3. Who is the target user?**
Developers and small teams who need internal automation, API checks, webhook glue, or AI-assisted steps but do not want the operational weight of a full workflow platform. It is not aimed at large enterprises yet.

**Q4. What are the major runtime components?**
A Next.js web process for UI and APIs, a long-running Node worker for queue execution/scheduling, and PostgreSQL for workflows, runs, node runs, events, schedules, sessions, and credentials. External HTTP APIs and AI providers are called by the worker.

**Q5. Why separate the web and worker?**
Workflow execution can involve network timeouts, retries, AI calls, and delays. Running that inside an HTTP request would hit serverless/request timeouts, block the UI, and make failures harder to reason about. The worker also owns cron scheduling and the reaper.

**Q6. Can it run as one process?**
Yes for deployment convenience. `npm run start:all` runs `next start` and the worker under `concurrently` in one container. The processes are still separate; it only changes the deployment topology. The architecture document describes the two-process model.

**Q7. Why Next.js?**
The project needs server rendering for authenticated pages, route handlers for APIs, React for a complex canvas UI, and a shared TypeScript runtime with the worker. Next.js 16 provides all of those in one framework, and the App Router keeps server data fetching close to pages.

**Q8. Why PostgreSQL?**
It provides ACID transactions, row-level locking, JSONB, indexes, foreign keys, and a mature operational story. It can act as both the application database and the queue, removing Redis from the deployment. Neon and Railway both offer managed Postgres.

**Q9. Why Drizzle ORM?**
Drizzle keeps the schema in TypeScript and generates SQL migrations without hiding the SQL. I use it for schema/queries but drop to explicit SQL for the queue claim and scheduler because those semantics should be visible.

**Q10. Why React Flow?**
The product is a graph editor. React Flow provides nodes, handles, edges, pan/zoom, minimap, and controlled state. Building that interaction model from scratch would be a separate project. Its custom node API fits the typed node cards.

**Q11. Why TypeScript?**
The workflow graph crosses the builder, API validation, engine, worker, database queries, and tests. Shared types and discriminated unions catch contract drift at compile time. Zod handles the untrusted runtime boundary.

**Q12. Why Tailwind with a custom design system?**
The UI is dense and highly custom. Tailwind gives fast, consistent spacing/color work; the tokens and component classes in `globals.css` avoid a generic component-library look and keep the design language explicit.

**Q13. Why JSONB for the workflow graph?**
The graph is user-authored, changes as a whole, and is read as a whole by the executor. JSONB avoids joins across normalized node/edge tables and supports flexible node config. The cost is that Postgres cannot enforce graph invariants, so the application validator is mandatory.

**Q14. What is the deployment topology?**
Option A: one Railway service running web + worker plus Railway Postgres. Option B: Vercel for the web app, Neon for Postgres, and a Railway worker service. Both are documented in `DEPLOYMENT.md`.

### B. Data model

**Q15. What exactly is stored in `workflows.graph`?**
An object with `nodes` and `edges`. Each node has `id`, `type`, `name`, `position`, and `config`. Each edge has `id`, `source`, `target`, `sourceHandle` (for condition branches), and a label.

**Q16. What are the eight tables?**
`users`, `sessions`, `workflows`, `schedules`, `credentials`, `runs`, `node_runs`, and `run_events`.

**Q17. How do the tables relate?**
A user owns workflows and credentials. A workflow owns one optional schedule and many runs. A run owns node runs and events. Deletes cascade from user to workflow, and from workflow to schedules/runs. Credentials are user-scoped so they can be reused by multiple HTTP nodes.

**Q18. Why exactly one trigger per workflow?**
It gives the executor one unambiguous entry point and keeps trigger configuration simple. Multiple triggers would require defining whether they share input, how conflicts work, and whether they can be enabled independently. That is a valid future feature but not in this scope.

**Q19. What indexes exist and why?**
- `users.email` unique — login identity.
- `sessions.user_id` — session cleanup/lookup.
- `workflows.user_id` — workspace listing.
- `workflows.webhook_token` unique — fast, collision-free webhook lookup.
- `schedules.(enabled, next_run_at)` — due-schedule scans.
- `credentials.user_id` — credential options.
- `runs.(workflow_id, created_at)` and `runs.(status, created_at)` — history and queue claims.
- `node_runs.(run_id, node_id)` unique — one row per node per run.
- `run_events.(run_id, id)` — SSE cursor queries.

**Q20. Why store run events separately from node runs?**
`node_runs` stores current per-step state. `run_events` is an append-only chronological log used by the UI and SSE. Separating them makes the event stream cheap to cursor through and prevents log volume from mutating node state.

**Q21. What happens to run data when a workflow is deleted?**
Cascades remove schedules, runs, node runs, and events. Credentials remain because they belong to the user, not the workflow.

**Q22. Do you have a retention policy?**
No. This is a known production gap. `run_events` and payloads grow with usage; a real deployment needs retention/archival and a payload-size policy per plan.

**Q23. How are migrations managed?**
Drizzle Kit generates checked-in SQL migrations from `lib/db/schema.ts`. `scripts/migrate.ts` applies them. CI runs migrations against a disposable Postgres service, which catches schema mismatch early.

**Q24. Why `prepare: false` in the Postgres client?**
It avoids prepared statements, which makes the app compatible with transaction-mode poolers such as PgBouncer/Neon's pooled connections. It is a deliberate compatibility trade-off, not a performance claim.

**Q25. Why no Redis or message broker?**
The project’s core constraint is low operational surface area. Postgres row locks provide a correct queue and keep queued state transactionally close to run state. The cost is polling latency and lower throughput than a dedicated broker; at high volume I would introduce one or use `LISTEN/NOTIFY`.

### C. Queue, scheduler, and concurrency

**Q26. How is a run queued?**
The trigger path inserts a `runs` row with `status = 'queued'`, trigger type, and input. It never executes inline.

**Q27. How does a worker claim a run?**
With one atomic statement:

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

**Q28. What does `FOR UPDATE SKIP LOCKED` do?**
It locks the selected row for the transaction and makes other workers skip already-locked rows instead of waiting. This lets multiple workers claim different jobs concurrently without double-claiming.

**Q29. What if two workers start at the same moment?**
Postgres serializes the row lock. The first transaction claims and updates the row; the other sees a different row or none. There is no application-level lock needed.

**Q30. What happens if the worker crashes mid-run?**
The run stays `running`; node runs may be running/pending. The reaper marks runs older than 15 minutes as failed. There is no resume-from-node yet, so an operator would retry and accept possible repeated side effects.

**Q31. Is execution exactly-once?**
No. It is at-least-once for triggers and retries. A webhook sender retry or an HTTP retry can repeat a side effect. Idempotency keys are on the roadmap.

**Q32. How do you prevent duplicate manual runs?**
The UI disables Run while a run is active, but the API does not enforce a single in-flight run per workflow. Two API calls can create two runs; that is a known gap.

**Q33. How does the scheduler work?**
Every 15 seconds a worker opens a transaction, selects due schedules `FOR UPDATE OF s SKIP LOCKED`, computes the next occurrence in the configured timezone, updates `next_run_at`, and enqueues one run for each due schedule.

**Q34. What happens if the service was down during scheduled times?**
It does not replay the whole backlog. It enqueues at most one run for the overdue schedule and advances to the next future occurrence. That prevents a restart storm.

**Q35. How are timezones handled?**
The workflow stores a cron expression and an IANA timezone. `cron-parser` computes the next occurrence with `tz`. The UI explains the schedule with `cronstrue`. DST edge cases deserve additional tests.

**Q36. Do draft or paused workflows fire triggers?**
No. Drafts can be run manually but schedules are disabled. Paused workflows disable their schedule and webhooks return 404 because the ingestion query requires `status = 'active'`.

**Q37. What is the reaper?**
A worker loop that marks runs stuck in `running` for more than 15 minutes as failed. It is a safety net for crashes, not a precise cancellation mechanism.

**Q38. How do you scale workers?**
Increase `WORKER_CONCURRENCY` or run more worker processes/services; row locks keep claims correct. However, scheduler/reaper loops would run in every worker, so production scaling should separate scheduling or elect one leader. Per-tenant fairness does not exist yet.

**Q39. Could the scheduler double-fire a schedule?**
The row lock and transaction make a schedule claim atomic. If multiple schedulers exist, one claims the due row and advances it; others skip it. Duplicated scheduler ticks are wasteful but not incorrect once the row is claimed.

**Q40. Why not use `LISTEN/NOTIFY` for the queue or run events?**
It would reduce polling latency and database reads, but adds a stateful channel and reconnection logic. The current polling model is simpler and survives reloads because the source of truth is a table. It is a documented scaling improvement.

### D. DAG and execution engine

**Q41. What is a DAG?**
A directed acyclic graph: edges have direction and there is no path that returns to a node. Workflows are DAGs so execution cannot loop forever through a cycle.

**Q42. What graph invariants are enforced?**
Exactly one trigger; unique node/edge IDs; edges reference existing nodes; no self-edges; trigger has no incoming edges; every node is reachable from the trigger; no cycles; condition edges use `true`/`false` handles; non-condition nodes do not; schedule cron/timezone are valid; required node config is non-empty; delay is within range.

**Q43. How do you detect a cycle?**
Kahn’s algorithm: compute indegrees, repeatedly remove zero-indegree nodes, and count visited nodes. If visited count is less than the node count, a cycle exists. The graph validator and topological sort share this logic.

**Q44. What is the complexity of topological sort?**
`O(V + E)` time and `O(V + E)` space, where V is nodes and E is edges.

**Q45. How do branches work at runtime?**
The engine maintains a set of active edges. A successful non-condition node activates all outgoing edges. A condition node evaluates its expression and activates only the edge whose `sourceHandle` matches `true` or `false`. A node with no active incoming edge is skipped.

**Q46. What does “skipped” mean?**
The node was not executed because its branch was not taken, or because an earlier node failed. It remains in the run history so the path is auditable.

**Q47. How are merged branches handled?**
If a node has multiple active incoming edges, the engine combines their source outputs into an object keyed by source node name. In the current templates, a condition merge has only one active branch at a time, so the input is normally the selected branch’s output.

**Q48. Why can a run be successful if some nodes are skipped?**
Skipped nodes are not failures; they are paths not taken. A run succeeds if every executed node succeeds and none fails. A condition that routes to one branch necessarily leaves the other branch skipped.

**Q49. How does templating work?**
A regex finds `{{ ... }}` expressions. Dot/bracket paths are resolved against a context containing `input`, `trigger`, `steps`, `nodes`, `run id`, and `now`. If the whole string is a single template, the raw value is returned so objects/booleans survive. Embedded templates are stringified.

**Q50. How are step references made human-readable?**
Node names are converted to unique camelCase keys. For example, “HTTP Request” becomes `httpRequest`; collisions get numeric suffixes. Both `steps.<key>` and raw node IDs under `nodes` are available.

**Q51. What does a condition receive and return?**
It receives the current input and passes it through unchanged to the selected branch. Its stored display output records the boolean result, branch, and expression. That preserves payload shape for downstream nodes.

**Q52. How do retries work?**
HTTP/AI nodes default to 3/2 attempts (capped at 5). On failure the engine waits 200ms, then 400ms, then 800ms, capped at 2s per wait. Each attempt updates `node_runs.attempt`; the final error is persisted.

**Q53. What happens after retries are exhausted?**
The node is marked failed, the run is marked failed, the error is stored, and all remaining nodes are skipped. The run event log records the failure.

**Q54. What timeouts exist?**
HTTP: 1–60s, default 10s. AI: 45s. Code: 2s. Condition: 1s. Delay: max 60s. The reaper catches runs stuck for 15 minutes.

**Q55. Why is delay capped at 60 seconds?**
The delay occupies a worker concurrency slot while waiting. A production design should re-enqueue delayed work instead of sleeping. The cap prevents a workflow from holding a worker indefinitely.

**Q56. Why can the “API health watchdog” run succeed even when the HTTP call returns 503?**
That workflow deliberately sets `throwOnError: false`. The HTTP node returns the 503 response as data, the condition evaluates `status >= 500`, and the true branch records an incident. The run is successful because the workflow handled the failure as designed. If `throwOnError` were true, the node would fail the run.

**Q57. How is huge payload data handled?**
Webhooks and JSON bodies are capped at 256KB. HTTP responses are capped at 1MB. Persisted JSON is recursively clipped (string length, array length, depth, circular references) to avoid JSONB bloat and serialization crashes.

**Q58. What if the graph is changed in the database after saving?**
The worker validates the graph again before execution. A graph that bypassed the API and became invalid fails the run instead of executing undefined behavior.

**Q59. What exactly is persisted per node?**
Status, attempt count, input, output, error, start/finish timestamps, and duration. The run stores status, trigger, input, output, error, duration, and timestamps.

**Q60. Does the engine execute independent branches in parallel?**
No. It walks the graph in topological order sequentially. Branches control which nodes run, not concurrent execution. Parallel node execution is a future engineering improvement.

**Q61. What is stored as the run output?**
The output of the last executed node on the active path. The full per-node trail is available separately.

### E. API, auth, and security

**Q62. How does authentication work?**
Sign-up hashes the password with scrypt and creates a user plus a starter workflow. Login verifies the hash and creates a session. A random 32-byte token is sent in an httpOnly cookie; only its SHA-256 hash is stored in `sessions`.

**Q63. Why hash session tokens?**
If the database leaks, stored hashes cannot be replayed as session cookies. Hashing is cheap and removes plaintext bearer tokens from the database.

**Q64. What cookie flags are used?**
`httpOnly`, `SameSite=Lax`, `path=/`, 30-day expiry, and `Secure` in production. `COOKIE_SECURE=false` exists only for plain-HTTP self-hosting tests; HTTPS is the expected deployment.

**Q65. How are passwords stored?**
scrypt with a random 16-byte salt, N=16384, r=8, p=1, and a 64-byte derived key. Verification compares derived bytes in constant time. There is no plaintext password storage.

**Q66. How are credentials encrypted?**
AES-256-GCM. The value is serialized, encrypted with a random 12-byte IV, and stored as `v1.iv.tag.ciphertext`. The 32-byte key comes from `ENCRYPTION_KEY`. The API returns only credential metadata.

**Q67. What happens if the encryption key is lost or rotated?**
Existing credentials cannot be decrypted. They must be re-entered. This is documented; key rotation needs a planned migration or re-entry flow.

**Q68. How does an HTTP node use a credential?**
The node stores only a credential ID. At execution time the worker loads the credential by ID and user, decrypts it, and injects `Authorization: Bearer`, HTTP Basic, or the configured API-key header. The browser never receives the secret.

**Q69. How are webhooks protected?**
Each webhook trigger has a random token. If a shared secret is configured, the caller must send it in `x-relay-secret`; comparison uses SHA-256 plus `timingSafeEqual`. The route also rate-limits and caps the body.

**Q70. What is SSRF and how is it prevented?**
SSRF tricks a server into requesting internal/private resources. Relay validates the protocol, rejects URLs with embedded credentials, blocks localhost/private/link-local/metadata addresses, resolves hostnames and checks every resolved IP, and re-validates redirects. `ALLOW_PRIVATE_HTTP` bypasses private-range checks only for local demo use.

**Q71. Is CSRF fully handled?**
The main mitigation is `SameSite=Lax` cookies plus JSON-only state-changing APIs. There is no per-request CSRF token. That is a reasonable baseline for this scope but a hardening item for a high-risk production deployment.

**Q72. How do you prevent XSS and SQL injection?**
XSS: React escapes rendered strings; payloads are shown in `<pre>` text; there is no `dangerouslySetInnerHTML`. SQL injection: Drizzle parameterizes queries, and the few raw SQL statements also use parameters.

**Q73. How is data isolated between users?**
Every workflow, run, and credential query is scoped by the authenticated user ID. There is no Postgres row-level security yet, so a query bug could leak data. RLS is a documented production improvement.

**Q74. What rate limits exist?**
In-memory fixed windows on signup/login, demo provisioning, workflow creation, updates, manual runs, retries, credentials, webhooks, and the demo echo endpoint. They are per process, not distributed.

**Q75. What prevents memory or database abuse from large payloads?**
The API body reader caps JSON at 256KB; webhooks cap at 256KB; HTTP node responses cap at 1MB; code is capped at 20,000 characters; persisted JSON is recursively truncated.

**Q76. Can two demo visitors see each other’s data?**
The guest button creates a fresh guest account and sample workspace per visitor. The seeded `demo@relay.dev` account is shared if people use those credentials, so it should not contain sensitive data.

**Q77. How is guest data cleaned up?**
When a new guest is provisioned, guest accounts with email prefixes matching the demo pattern and older than seven days are deleted. Cascades remove their workflows/runs.

**Q78. Why use custom auth instead of Auth.js/Clerk?**
It keeps the dependency and redirect model small and demonstrates session/token fundamentals. The trade-off is missing provider integrations, email verification, password reset, MFA, and account recovery.

**Q79. What auth features are missing?**
Email verification, password reset, MFA, account deletion UI, session revocation UI, OAuth/social login, teams, and role-based permissions.

**Q80. What does the health endpoint do?**
`GET /api/health` runs `select 1` and returns 200 with service/database status, or 503 if the database is unreachable. It is useful for Railway/Vercel checks and CI smoke tests.

**Q81. How are sessions invalidated?**
Logout deletes the session row and clears the cookie. Expiry is checked on every session lookup. There is no “sign out all devices” or password-change invalidation yet.

**Q82. Are secrets ever logged?**
Credential plaintext is never returned to the client. Webhook secrets are excluded from stored input. HTTP headers built from credentials are passed to `fetch` but not written to run events. Care still needs to be taken when debugging provider errors.

**Q83. What does the database see for credentials?**
Only ciphertext, IV, auth tag, and metadata (name/type/user/timestamps). The key lives outside the database in an environment variable.

**Q84. Why do webhooks return 404 for paused workflows?**
The lookup requires `webhook_token` and `status = 'active'`. Returning 404 rather than “paused” avoids revealing workflow state to an unauthenticated caller.

**Q85. What is the difference between 401 and 404 on webhooks?**
401 means the webhook exists and is active but the shared secret is missing or wrong. 404 means the token is unknown or the workflow is not active. This is a deliberate information-disclosure trade-off.

### F. Real-time and frontend

**Q86. How does SSE work in this project?**
The worker writes rows to `run_events`. `GET /api/runs/:id/events` polls that table by ID cursor every 700ms, sends `log` frames, sends heartbeats, and closes on a terminal run status. The client uses `EventSource`.

**Q87. Why SSE instead of WebSockets?**
Execution updates are one-way. SSE is simpler over HTTP, reconnects automatically, and requires no custom protocol or server state. WebSockets would be appropriate for bidirectional collaboration or presence.

**Q88. What if the SSE connection drops?**
EventSource reconnects. The builder also polls run detail every four seconds while a run is active. Run detail pages auto-refresh server data while the run is queued/running.

**Q89. How is builder state saved?**
React Flow nodes/edges are the editing state. On save, they are serialized into the canonical graph (positions included), validated client-side, and sent via `PATCH /api/workflows/:id`. The server validates again and synchronizes trigger metadata.

**Q90. How do node badges update live?**
SSE `node.started`, `node.succeeded`, and `node.failed` events carry a node ID. The builder updates that node’s `data.runStatus`, which re-renders the custom node card. On completion, a detail fetch applies skipped statuses too.

**Q91. Why is the builder a full-screen route?**
The canvas needs horizontal room and the sidebar would reduce it, especially with palette and inspector panels. The route lives in a separate auth-only layout; the logo links back to the dashboard.

**Q92. How does the builder prevent invalid connections?**
It rejects self-connections, connections into a trigger, duplicate edges, cycles, and condition connections without a true/false handle. The server validator independently enforces the same invariants.

**Q93. How are types shared between server and client?**
`lib/types.ts`, `lib/nodes.ts`, and the Zod schemas define the graph/node contracts. Builder props, API payloads, engine functions, and tests use those types. Dates are serialized to ISO strings at the server-to-client boundary.

**Q94. Is the UI accessible?**
It uses semantic labels, focus styles, buttons, form labels, and an escape/backdrop-closable modal. It has not had a formal WCAG audit; keyboard focus trapping in modals and screen-reader review are future work.

**Q95. Any React performance concerns?**
The builder re-renders on node/edge changes, SSE events, and panel state. Node components are `memo`-ized, graph/validation are memoized, and event lists are capped. Large graphs would benefit from virtualization, selective subscriptions, or a state store.

**Q96. Why use server components for dashboard/run pages?**
They query the database directly on the server, avoid exposing credentials/DB access to the client, and reduce client state. Interactive pieces (register/edit/retry/live refresh) are isolated client components.

**Q97. How do run filters and pagination work?**
The runs page reads query params, builds SQL conditions for status/trigger/workflow, applies limit/offset, and calculates total pages. Filters use a normal GET form, so the state is shareable/bookmarkable.

**Q98. Why is React Flow a good fit?**
The workflow is literally a graph. React Flow supports custom nodes, handles, edge labels, zoom/pan, minimap, selection, and controlled updates. The alternative was building canvas hit-testing and edge routing from scratch.

**Q99. Why no WebSocket collaboration?**
It is a single-user builder in this scope. Multi-user presence and CRDT-based co-editing would be a separate project. SSE is sufficient for server-to-client run telemetry.

### G. AI and the code sandbox

**Q100. How does the AI node work?**
It resolves the system and user prompts, calls an OpenAI-compatible `/chat/completions` endpoint with a 45-second timeout, and stores `{ text, model, simulated, usage? }`. The model can be overridden per node.

**Q101. What happens with no AI key?**
It returns a deterministic simulated response and marks `simulated: true`. The UI labels simulated mode so demos remain honest. No network call or cost occurs.

**Q102. Is the AI vendor-locked?**
No. Any provider exposing an OpenAI-compatible chat completions API works, including OpenAI, Groq, OpenRouter, and local Ollama with the right base URL/model.

**Q103. Can the AI node execute tools or code?**
No. It returns text data. There is no tool-calling loop and no automatic execution of model output. A user can pass the text into an HTTP or Code node explicitly.

**Q104. What about prompt injection?**
Prompts can be manipulated by untrusted input, but the AI node has no privileges beyond making a text request. The main risks are incorrect downstream data and data sent to the provider. There are no guardrails/evaluations yet.

**Q105. How is user code run?**
The Code node and condition expressions run in Node’s `vm` context with a timeout, no `require`, no `process`, and a small set of globals. Code must return synchronously. Logs are captured and persisted.

**Q106. Is `vm` a secure sandbox?**
No. `node:vm` is not a security boundary against hostile code. It is acceptable for trusted, authenticated users in this portfolio scope. Production should use isolated-vm, a separate process/container, gVisor, or Firecracker.

**Q107. Can user code access secrets or the network?**
It has no direct `require`, `process`, `fetch`, or environment access. It receives only the workflow template context. It could still be unsafe if `vm` escapes; that is exactly why the limitation is documented.

**Q108. What timeout protects against infinite loops?**
2 seconds for code, 1 second for conditions. The VM throws after the timeout.

### H. Testing, CI, deployment, and scaling

**Q109. What do the tests cover?**
Graph validation/cycles/reachability, topological order, templates and step-key collisions, branch selection, skipped paths, retries/backoff, HTTP failure behavior, AES-GCM, hashing, SSRF rules, and payload truncation. There are 36 tests across five files.

**Q110. What is not tested?**
There is no Playwright browser suite, no API route integration suite beyond the smoke script, no load test, no DST-specific cron suite, and no fuzz testing for templates/JSON. These are explicit gaps.

**Q111. What does the smoke test verify?**
It logs in, creates and deletes a credential, configures a webhook secret, proves 401 without the secret and 202 with it, checks credential header injection, verifies the condition branch, rejects an invalid graph, creates/deletes a template workflow, and restores the demo graph.

**Q112. What does CI do?**
On Node 22 with a Postgres 17 service: install, lint, typecheck, unit tests, migrate, seed, and production build. It does not deploy.

**Q113. How is the Docker image built?**
Multi-stage: install dependencies, build Next.js, copy into a Node 22 Alpine runner, and prune dev dependencies. The default command starts the web app; override it with `npm run worker` or `npm run start:all`.

**Q114. How does Railway all-in-one work?**
One Docker service runs web + worker, plus Railway Postgres. Set `DATABASE_URL`, `APP_URL`, `ENCRYPTION_KEY`, `ALLOW_PRIVATE_HTTP=false`, and optional AI vars. Start command `npm run start:all`; health path `/api/health`.

**Q115. How does Vercel + Neon + Railway work?**
Vercel hosts the Next.js web app against Neon’s pooled URL. Railway runs the worker against the same database (direct URL preferred). The worker owns queue execution/scheduling; Vercel only serves the web and API.

**Q116. Why can’t Vercel run the worker?**
Serverless functions are request-scoped and time-limited; a worker polls continuously and may execute retries/delays. It needs a long-running host. SSE can stream on Vercel for short runs, with `maxDuration = 60`.

**Q117. How would you scale to 10x traffic?**
Separate scheduler leadership, run more workers with fair concurrency, add `LISTEN/NOTIFY` or a broker, partition runs/events, add retention/archival, cache dashboard aggregates, and monitor queue latency. I would not claim it scales today without load tests.

**Q118. What metrics would you add?**
Queue depth and oldest-queued age, claim latency, run success rate, p50/p95 duration, retry rate, node error rate, SSE lag/disconnects, worker utilization, and DB pool saturation.

**Q119. What is the biggest technical weakness?**
The `vm` sandbox is not secure, delivery is at-least-once, and there is no RLS/teams layer. Those are followed by no cancellation/resume and no retention policy.

**Q120. Why not use Temporal or a workflow library?**
Temporal is excellent for durable, versioned, large-scale workflows, but it adds a cluster/server, SDK concepts, and operational complexity that would dwarf this project. Relay intentionally implements the core mechanics to show understanding.

**Q121. How would you add a new node type?**
Add it to the `NodeType` union and registry/default config, add executor logic, add the config UI, update validation if it needs special rules, update the palette, and add engine tests. Persisted graphs use the string type, so no migration is needed.

**Q122. How would you add teams?**
Introduce `workspaces` and `workspace_members`, move ownership from `user_id` to workspace, add membership checks/roles, enable Postgres RLS, update every query and API, and add invitation/role flows. It is a schema-and-auth project, not a UI toggle.

**Q123. How would you add run cancellation?**
Add a `cancel_requested` state/flag, expose an API that checks terminal status, have the worker check between nodes (and abort HTTP where possible), mark remaining nodes skipped/cancelled, and stream a cancellation event. Mid-node cancellation still needs cooperative timeouts.

**Q124. How would you add idempotency?**
Accept an idempotency key on webhooks/API, store it with a unique constraint per workflow, return the existing run for duplicates, and add per-node idempotency keys for outbound HTTP. This prevents repeated side effects from retries.

**Q125. Why no dead-letter queue?**
It is on the roadmap. Failed runs are visible, but there is no automatic isolated queue/alert path for repeated failures. A DLQ would improve operations.

**Q126. Why no email/Slack notification node?**
The HTTP node can call Slack/email APIs, but there are no first-class connectors. Adding them means provider-specific auth, payload templates, error mapping, and tests.

**Q127. Why did you not implement RBAC?**
The scope is single-user workspaces. Roles without RLS would be cosmetic. Proper RBAC needs authz checks at every read/write and database-level enforcement.

**Q128. Is the app production-ready?**
It is deployable and functional for a trusted demo/small team, but it is not enterprise production-ready. The gaps are hard sandboxing, at-least-once semantics, RLS/teams, retention, distributed rate limits, MFA/recovery, and load testing.

### I. Debugging and scenario questions

**Q129. Runs stay queued forever. How do you debug?**
Check that the worker is running and points at the same `DATABASE_URL`; inspect `runs` for queued rows; check worker logs for connection/claim errors; confirm the start command includes the worker; check database health. On Railway all-in-one, the log must show both `[web]` and `[worker]`.

**Q130. A run succeeds but the wrong branch executed. How do you debug?**
Open the condition node run and inspect its stored result (`passed`, `branch`, expression). Check the input payload and template resolution. Verify the edge’s `sourceHandle` is true/false on the right nodes. Remember that a condition passes the input through unchanged.

**Q131. Webhook returns 404. Why?**
The workflow is not active, the token is wrong/old, or the workflow was deleted/paused. Copy the URL from the builder again; activate the workflow; verify the token in the DB if necessary.

**Q132. Webhook returns 401. Why?**
A shared secret is configured but the caller did not send the correct `x-relay-secret` header, or sent a query secret when the code path is header-based. Check the trigger config and the exact header value.

**Q133. A credential is not working. How do you debug?**
Confirm the credential still exists and belongs to the same user; check the HTTP node’s credential selection; check the workflow was saved after changing it; inspect the node error. If `ENCRYPTION_KEY` changed, old ciphertext is unreadable and the node will report a decryption failure.

**Q134. Health check returns 503. What next?**
`DATABASE_URL` is wrong, the DB is asleep/unreachable, migrations were not run, or the provider requires SSL/pooling settings. Verify the connection string from the provider and run `npm run db:migrate`.

**Q135. Login returns 200 but authenticated API calls return 401.**
In production the session cookie is `Secure`; plain HTTP clients (including local production tests) will not store/send it. Use HTTPS, or set `COOKIE_SECURE=false` only for local HTTP testing. Also verify the cookie domain/path and that the browser has cookies enabled.

**Q136. Worker logs show ECONNREFUSED to 5432.**
Postgres is not running or the worker’s `DATABASE_URL` points at localhost instead of the managed database. Start Docker/Postgres locally or set the provider URL on the worker service.

**Q137. Docker container starts, web works, but runs stay queued.**
The container is only running `npm start`. Set the Railway start command to `npm run start:all`, or deploy a separate worker with `npm run worker`.

**Q138. AI node says “simulated” unexpectedly.**
No `AI_API_KEY` (or `OPENAI_API_KEY`) is configured in the worker environment. Set the key/base URL/model on the worker and redeploy; simulated mode is intentional without a key.

**Q139. Live console stops updating but the run finishes.**
The SSE stream may have dropped or the client fell back to polling. Refresh the run detail page; the persisted events are the source of truth. If it persists, check browser/network/proxy buffering for SSE.

**Q140. Database grows quickly. What do you do?**
Inspect `run_events` and payload sizes. Add retention/archival, reduce event chatter, cap payloads more aggressively, and partition/archive old runs. Current code has no automatic retention.

**Q141. A workflow succeeds despite a 503 upstream. Is that a bug?**
Usually not. If the HTTP node has `throwOnError: false`, 503 is returned as data so a condition can handle it. The run records success because the workflow handled the condition; the node output shows the 503. If the expectation is failure, set `throwOnError: true`.

**Q142. Build passes but a page fails at runtime.**
The build does not query the database. At runtime, missing env vars, an unmigrated DB, a missing session, or a bad deployment URL can fail. Check `/api/health`, server logs, and the specific page’s data query.

**Q143. A node is marked skipped. Is that an error?**
No. It means the branch leading to it was not taken or an earlier node failed. Inspect the condition result and upstream node statuses.

**Q144. Why does the builder show old node statuses when I open it?**
It loads the latest run’s node states as context. Those are historical, not live, until a new run starts. The console labels completed runs.

### J. Fundamentals they may pivot to

**Q145. What is the difference between a client and a server?**
The client runs in the user’s browser and renders the UI; the server handles trusted logic, database access, auth, and outbound calls. Relay’s client never receives secrets or direct DB access.

**Q146. What is REST?**
A resource-oriented HTTP API style using methods and URLs, e.g. `GET /api/workflows`, `PATCH /api/workflows/:id`, `POST /api/workflows/:id/run`. Relay’s API is REST-ish JSON.

**Q147. What do HTTP status codes mean here?**
200/201 success, 202 accepted/queued, 400 invalid input, 401 unauthenticated, 403/404 ownership/not found, 429 rate-limited, 500 server error, 503 database/health unavailable.

**Q148. What is a relational database?**
Data organized into tables with rows, columns, keys, and relationships. Postgres adds ACID transactions, constraints, indexes, JSONB, and row locking.

**Q149. What is ACID?**
Atomicity (all-or-nothing), Consistency (constraints hold), Isolation (concurrent transactions don’t corrupt each other), Durability (committed data survives crashes).

**Q150. Primary key vs foreign key vs index?**
A primary key uniquely identifies a row. A foreign key references another table’s key and enforces referential integrity. An index speeds lookups/scans at the cost of write/storage overhead.

**Q151. What is a transaction?**
A group of statements that commit or roll back together. The scheduler and claim logic rely on transactions/row locks to avoid double work.

**Q152. What is a race condition?**
When correctness depends on timing between concurrent operations. Two workers claiming the same queue row is the classic example; `SKIP LOCKED` prevents it.

**Q153. What is a deadlock?**
Two transactions each holding a lock the other needs. Postgres can detect and abort one. Relay keeps claims short and row-scoped to reduce risk.

**Q154. Optimistic vs pessimistic locking?**
Optimistic checks a version at write time and retries on conflict. Pessimistic locks rows before use. Relay’s queue uses pessimistic row locks (`FOR UPDATE`).

**Q155. What is a queue?**
A buffer of work items consumed by workers. Relay uses a DB table as the queue with FIFO ordering by `created_at`.

**Q156. At-least-once vs exactly-once?**
At-least-once may process a message more than once; exactly-once guarantees one effective processing. Exactly-once is very hard across external side effects; Relay is at-least-once.

**Q157. What is idempotency?**
An operation can be repeated without changing the result beyond the first time. Relay does not yet enforce idempotency keys, so retried HTTP requests may repeat side effects.

**Q158. Hashing vs encryption?**
Hashing is one-way (passwords, session lookup); encryption is reversible with a key (credentials). Relay uses scrypt/SHA-256 for hashes and AES-256-GCM for encryption.

**Q159. What is a salt?**
Random data added before hashing so identical passwords produce different hashes and precomputed tables are less useful. Relay uses a random per-password scrypt salt.

**Q160. Authentication vs authorization?**
Authentication proves who you are (login/session). Authorization decides what you may do (ownership checks; RBAC/RLS are future work).

**Q161. Session vs JWT?**
A session stores server-side state and sends an opaque token; revocation is easy. A JWT is self-contained and signed; revocation is harder. Relay uses opaque, hashed session tokens.

**Q162. SSR vs CSR?**
Server-side rendering produces HTML/data on the server; client-side rendering runs in the browser. Relay uses server components/pages for data-heavy pages and client components for the builder/forms.

**Q163. What is hydration?**
React attaches event handlers to server-rendered HTML in the browser. A hydration mismatch happens when server/client output differs; shared deterministic rendering avoids it.

**Q164. What is an ORM?**
An object-relational mapper maps tables/types to code. Drizzle provides typed schema/query building while still generating SQL; explicit SQL is used for queue semantics.

**Q165. What is a migration?**
A versioned schema change applied in order. Relay commits Drizzle-generated SQL migrations and applies them with a script.

**Q166. What is Docker?**
A container image packages the app and its runtime dependencies. Relay’s multi-stage image builds the web app and can run the worker with a command override.

**Q167. What is CI/CD?**
Continuous integration automatically checks every change (lint/test/build); continuous delivery/deployment ships it. Relay has CI but deliberately leaves deployment manual.

**Q168. XSS, CSRF, SQL injection, SSRF?**
XSS injects script into rendered pages; CSRF makes a logged-in browser send unwanted requests; SQL injection alters queries; SSRF makes the server fetch internal resources. Relay mitigates with React escaping, SameSite cookies, parameterized queries, and the SSRF guard.

**Q169. Webhook vs polling vs cron?**
A webhook is pushed by an external system. Polling asks repeatedly. Cron is a time-based schedule. Relay supports webhooks, schedules, and manual triggers; HTTP nodes can poll APIs.

**Q170. SSE vs WebSockets?**
SSE is one-way server-to-client over HTTP and reconnects automatically. WebSockets are bidirectional and stateful. Relay only needs server-to-client run updates.

**Q171. What is horizontal scaling?**
Adding more instances (web/worker) rather than a bigger machine. Queue claims are safe across workers, but scheduler leadership, shared rate limits, and DB connection pools need attention.

**Q172. What is observability?**
The ability to understand system behavior from logs, metrics, and traces. Relay has run events and structured worker logs, but no metrics/tracing yet.

**Q173. What is p95 latency?**
The 95th percentile: 95% of requests are faster, 5% slower. It is more useful than an average for tail latency; Relay does not yet report it.

**Q174. What is eventual consistency?**
Replicas/readers may temporarily see stale state. Relay’s primary DB is strongly consistent; SSE polling/event delivery can lag by design.

**Q175. What is Big-O of the graph work?**
Validation and topological sort are `O(V + E)` time for V nodes and E edges; rendering and persistence add their own costs. The 80-node/200-edge caps keep worst cases bounded.

**Q176. Why 80 nodes and 200 edges?**
They bound runtime, JSONB size, UI complexity, and abuse. The limits are arbitrary product constraints, not fundamental engine limits.

**Q177. Why is the workflow limit 40 per user?**
It bounds demo resource usage and dashboard queries. It is a product guard, not a deep architectural limit.

**Q178. What is the `run_events` cursor?**
The bigserial `id`. The SSE endpoint remembers the last sent ID and requests rows greater than it, which avoids duplicates and survives reconnects.

**Q179. Why is the health check a DB query instead of just 200?**
A 200 from a process that cannot reach its database is not a healthy service. `select 1` verifies the critical dependency.

**Q180. Why commit the lockfile?**
`npm ci` uses it to install an exact dependency tree, making CI and Docker reproducible and reducing supply-chain drift.

---

## Part 2 — Non-technical questions

Answers here avoid jargon where possible. Analogies are deliberate.

**N1. What is Relay in one sentence?**
A visual tool for connecting online steps together so they run automatically, with a built-in record of what happened.

**N2. What is a workflow, in simple words?**
A recipe: “When this happens, do step one, then step two, and if a condition is true, take this path instead.”

**N3. What is a trigger?**
The thing that starts the recipe: a button, a message from another service (webhook), or a schedule.

**N4. What is a node?**
One step in the recipe, such as “call this website,” “check a value,” or “ask an AI to summarize.”

**N5. Who would use this?**
A developer or small team that needs internal automation but wants to see and control how it runs. Not a large enterprise yet.

**N6. Why not just use scripts and cron?**
Scripts can work, but they scatter the logic, retries, credentials, and evidence. Relay puts the recipe, the runner, and the history in one place and makes failures visible.

**N7. Why not just use Zapier or n8n?**
Those are mature platforms with many integrations. Relay is self-hosted, deliberately small, and transparent about execution. It is a learning and control project, not a claim to replace them.

**N8. Do I need to know programming to use it?**
You can build many flows from templates and the visual nodes. The Code node is optional and is for people who want custom logic.

**N9. How do I create a workflow?**
Pick a template or start blank, drag nodes onto the canvas, connect them, configure the trigger and steps, save, and activate it.

**N10. What happens when I press Run?**
The app saves the workflow, puts a run ticket in the database, and a worker picks it up. The browser shows the steps as they happen.

**N11. Why is there a queue and a worker?**
The queue is like a ticket line for work. The worker is the person processing tickets. This lets the website stay responsive while slow steps run in the background.

**N12. What is the database for?**
It is the filing cabinet: workflows, run history, schedules, users, and encrypted credentials.

**N13. What is a server or the cloud?**
A server is a computer that runs the app. The cloud is rented servers. Relay can run on your computer or on a hosting service.

**N14. What are an API, webhook, and cron?**
An API is a way for software to talk to software. A webhook is a doorbell another service rings when something happens. Cron is an alarm clock for schedules.

**N15. Is my data safe?**
For a demo, use non-sensitive data. The app has password hashing, encrypted credentials, and access checks, but it is not hardened for regulated or sensitive production data yet.

**N16. How are passwords and service keys stored?**
Account passwords are stored as irreversible hashes. Service credentials are stored in an encrypted box; the key is kept outside the database. The browser never gets the raw secret back.

**N17. Does the AI see my data?**
Only the prompt configured in the AI node is sent, and only if an AI provider key is set. Without a key, the app returns a labeled simulated answer locally.

**N18. Is AI required?**
No. The AI node is optional. HTTP, conditions, schedules, and code work without any AI provider.

**N19. How much does it cost?**
The software is free to self-host. You may pay for hosting, a managed database, and any AI provider usage. The demo runs locally at no cloud cost.

**N20. Can it run when my computer is off?**
The local app cannot. For 24/7 operation, deploy the web app, database, and worker to a hosting service. The deployment guide explains the options.

**N21. What if the internet goes down?**
If a step calls an external service, that step fails and the failure is recorded. Some steps retry automatically. The whole run is not retried automatically.

**N22. Can it send email or Slack messages?**
Yes, through an HTTP step that calls the provider’s API. There are no pre-built email/Slack nodes yet, so you configure the request yourself.

**N23. Will this replace developers or employees?**
No. It automates repetitive steps. Someone still designs the workflow, verifies the result, and handles exceptions.

**N24. Can multiple people use the same workspace?**
Not yet. Accounts are effectively single-user; there are no teams, roles, or shared workspaces. That is on the roadmap.

**N25. Is there a mobile app?**
No native app. The web interface is responsive and works on smaller screens.

**N26. Is it open source?**
It is MIT-licensed, which allows reuse and modification. The GitHub repository is currently private by choice; it can be made public later.

**N27. Why is it called Relay?**
Like a relay race, data is passed from one step to the next. The run hands the baton through the workflow.

**N28. What was the hardest part?**
Getting the execution semantics right: preventing double claims, deciding which branch is active, recording skipped nodes honestly, and making retries/finalization visible without losing state.

**N29. What are you most proud of?**
The live execution trail. When a run happens, you can inspect exactly what each step received, returned, how long it took, and what failed.

**N30. How do you know it works?**
There are 36 automated tests, an end-to-end smoke test, a production start test, and a demo workspace with real runs. The run history itself is the evidence.

**N31. What can’t it do?**
It is not an enterprise platform. It has no teams/RBAC, no hard code sandbox, no exactly-once delivery, no cancellation/resume, no built-in email/Slack connectors, and no retention policy yet.

**N32. What would you add next?**
Idempotency, cancellation/resume, a dead-letter queue, a hard sandbox, Postgres `LISTEN/NOTIFY` for SSE, teams/RLS, retention, and OpenTelemetry.

**N33. Can I break it?**
The guest demo is isolated enough to experiment with, but do not put real secrets or sensitive data in it. You can create/delete workflows and runs.

**N34. How do I delete my data?**
Deleting a workflow removes its schedules and run history. Guest accounts are cleaned up after seven days. There is no self-service account-deletion screen yet.

**N35. Is it production-ready?**
For a small trusted demo, yes. For an enterprise or regulated environment, no; the limitations are documented and should be addressed first.

**N36. Does the AI train on my data?**
Relay does not train anything. A configured AI provider processes the prompt under its own terms; without a key, no data leaves the machine.

**N37. Can it handle thousands of users?**
Not proven. The design is intentionally small. There are no load tests, no teams/RLS, and the queue is Postgres polling. Scaling would need architectural work.

**N38. Why is the repo private?**
That was the owner’s choice during development. Deployment platforms can still access private repos; for a resume, a public repo is usually better so reviewers can inspect the code.

**N39. How would I show this to a recruiter?**
Open the landing page, sign into the demo, run the health workflow, open the node timeline, show the architecture page, then point to the README/`PROJECT_DETAILS.md`. Ideally, make the repo public and deploy a live URL.

**N40. What is the MIT license in plain language?**
You can use, copy, modify, and share the software, provided the copyright/license notice stays; there is no warranty.

**N41. How long did it take?**
It was built iteratively across design, engine, UI, testing, and hardening. Avoid inventing a precise hour count; describe it as an end-to-end build rather than a weekend demo.

**N42. What is the one thing to remember?**
It is not just a drag-and-drop UI: the graph is validated, runs are durable, failures are visible, and every step leaves a receipt.

**N43. Can it run offline?**
Locally, yes, except any HTTP nodes or live AI calls. Without an AI key, AI nodes use simulated output. The demo echo endpoint keeps templates usable offline.

**N44. Does it store account passwords in readable form?**
No. Passwords are hashed with scrypt; the original password cannot be recovered from the stored hash.

**N45. Can the owner see my credentials?**
Not through the app; the API returns only credential names/types. A server/database operator could decrypt them if they had the encryption key, so production key management matters.

**N46. Can it run workflows on a schedule?**
Yes. Cron schedules are evaluated in the chosen timezone. Drafts and paused workflows do not fire.

**N47. What happens if a workflow fails?**
The failed step and error are stored, remaining steps are marked skipped, and the run is marked failed. Retries happen automatically for eligible HTTP/AI steps before the failure is final.

**N48. Can I retry a failed run?**
Yes. “Run again” creates a new run with the same input. It does not resume from the failed node, so successful steps can run again.

**N49. Does it have a live log?**
Yes. The builder console streams node transitions over SSE; the run detail page shows the persisted event log.

**N50. Why should someone use this rather than one giant script?**
Visibility, retries, secrets isolation, a visual model, and a shared history. A script can be fine for a one-off; Relay is aimed at repeated workflows that need to be understood and maintained.

---

## Part 3 — Honest limitations and “do not claim” list

These are the questions where overclaiming will hurt credibility. State the limitation and the remedy.

**Do not claim:**

- “Exactly-once delivery.” It is at-least-once.
- “Enterprise-grade multi-tenancy / RBAC / RLS.” It is single-user with app-level ownership checks.
- “Secure sandbox for untrusted code.” `vm` is not a security boundary.
- “Runs can be canceled or resumed from a failed node.” Neither is implemented.
- “It scales to millions of runs.” No load tests or benchmarks exist.
- “It is deployed publicly.” Deployment is prepared, not executed.
- “The repo is public.” It is private by choice right now.
- “Built-in Slack/email integrations.” HTTP can call them, but there are no native nodes.
- “AI agents that take actions.” AI output is data; there is no tool execution loop.
- “Production-hardened security.” There are documented gaps: no CSRF token, no CSP, no RLS, in-memory rate limits.

**If asked “what is the weakest part?”** Answer with the three real ones:
1. `vm` is not a hard sandbox.
2. Delivery is at-least-once and there are no idempotency keys.
3. No teams/RLS/retention; the deployment surface is intentionally small.

**If asked “what would you do first?”**
Idempotency and a hard sandbox, because they affect correctness and security. Then cancellation/resume and a DLQ, then teams/RLS and retention.

**If asked “what did you not have time for?”**
Do not pretend it exists. Name the roadmap: E2E Playwright tests, load tests, metrics/tracing, email notifications, role management, account recovery, and a distributed rate limiter.

---

## Part 4 — Demo script

Use this order; each step has a purpose.

1. **Landing page** — explain the problem in one sentence: automation needs a visible execution trail.
2. **Architecture page** — show the browser → Next.js → Postgres ← worker flow.
3. **Sign in** with `demo@relay.dev` / `demo1234` (or the guest button).
4. **Dashboard** — show run volume, success rate, average duration, and active workflows.
5. **API health watchdog** — run it. Point out the 503 response, the condition, the true branch, and the skipped healthy branch.
6. **Run detail** — expand nodes; show input/output, attempt, duration, and event log. Explain why the run is successful despite the upstream 503.
7. **Support inbox triage** — show a webhook trigger, an AI draft, and a merged CRM step. Mention the secret field and the 256KB cap.
8. **Credentials** — explain AES-GCM, write-only values, and worker-only injection.
9. **Builder** — show drag/connect, true/false handles, validation, Save, and the live console. Do not hand-wave the graph.
10. **Close** — state one limitation and one next step. Honesty is more impressive than claiming everything.

---

## Part 5 — Answering when you do not know

Use this structure:

1. **Restate the question in your own words.** “You’re asking how I’d prevent duplicate side effects if the worker retries a webhook, right?”
2. **State what exists.** “Today the queue is at-least-once; there is no idempotency key.”
3. **Reason from principles.** “I’d add a unique delivery key table, return the existing run on a duplicate, and propagate an idempotency key to outbound HTTP.”
4. **Name the trade-off.** “That adds a DB lookup and a retention policy for keys, but it prevents duplicate side effects.”
5. **Never invent a feature.** “That is not implemented; here is how I would build it” is a strong answer.

A confident “I don’t know yet, but I would test it by…” is better than a fabricated claim. Viva examiners often test whether you understand boundaries, not whether you memorized every API.

---

## Part 6 — One-paragraph summary for the end

> Relay is a self-hosted workflow automation studio built around a durable Postgres queue and a typed DAG executor. The web app validates graphs and enqueues runs; a worker claims them atomically, executes nodes in topological order, follows condition branches, retries transient failures, and records every node transition. Runs are observable through SSE and a persisted event trail, credentials are encrypted at rest, and the deployment is deliberately small: one database, one web process, one worker. It is complete for its scope, and the limitations — at-least-once delivery, a non-hardened code sandbox, no teams/RLS, no cancellation/resume — are documented rather than hidden.
