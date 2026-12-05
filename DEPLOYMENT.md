# Deployment Guide

This repository creates no cloud resources on its own. This runbook is intentionally explicit so you can deploy without guessing.

Two shapes are supported:

| Option                                | Shape                                                          | Best for                                  | Cost                                                     |
| ------------------------------------- | -------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| **A. Railway all-in-one**             | One Docker service running web + worker, plus Railway Postgres | Fastest reliable public demo              | Railway trial/Hobby, roughly $5/month depending on usage |
| **B. Vercel + Neon + Railway worker** | Web on Vercel, database on Neon, worker on Railway             | Closest to the architecture in the README | Vercel/Neon free tiers; worker host may require a card   |

The app **requires a worker**. If only the web process is deployed, runs stay in `queued` forever.

---

## Before you start

1. **Generate a production encryption key:**

   ```bash
   npm run keygen
   ```

   Save the 64-character hex value somewhere safe. Do not reuse `.env.local`.

2. **Connect the private GitHub repo.** Both Railway and Vercel can access a private repo, but their GitHub app must be authorized for `Pardhu2329/Relay`.

3. **Decide the public URL.** You can create a platform domain first and set `APP_URL` after, then redeploy.

4. **Never commit production values.** `.env.local` is ignored; set platform variables in the dashboard or CLI.

---

## Option A — Railway all-in-one

This runs `next start` and the worker process in one container. It is the simplest reliable demo. The architecture still has separate runtime processes; they just share a container and a restart lifecycle.

### 1. Create the project

1. Sign in to Railway with GitHub.
2. Create a new project.
3. Add **Postgres** to the project.
4. Add a service from your GitHub repository (`relay`).
5. In the service settings:
   - **Builder:** Dockerfile (the repo contains a production `Dockerfile`).
   - **Start Command:** `npm run start:all`
   - **Healthcheck Path:** `/api/health`
   - **Restart policy:** On failure
   - **Public networking:** Generate a domain.

Railway injects `PORT`; do not set it manually. Next.js reads it automatically.

### 2. Variables

Set these on the application service:

| Variable             | Value                                                                       |
| -------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`       | Reference the Postgres service, e.g. `${{Postgres.DATABASE_URL}}`           |
| `APP_URL`            | The generated public domain, e.g. `https://relay-production.up.railway.app` |
| `ENCRYPTION_KEY`     | The 64-character key from `npm run keygen`                                  |
| `ALLOW_PRIVATE_HTTP` | `false`                                                                     |
| `AI_API_KEY`         | Optional, for live AI nodes                                                 |
| `AI_BASE_URL`        | Optional, default `https://api.openai.com/v1`                               |
| `AI_MODEL`           | Optional, default `gpt-4o-mini`                                             |
| `WORKER_CONCURRENCY` | Optional, default `2`                                                       |

Redeploy after changing `APP_URL`.

### 3. Apply migrations and seed the demo

You need the Postgres **public** connection URL, not the internal Railway hostname, when running from your machine.

In the Postgres service, open **Connect** and copy the public/TCP-proxy URL. Then in PowerShell from the repo:

```powershell
$env:DATABASE_URL="postgresql://postgres:...@...railway.app:.../railway"
$env:APP_URL="https://<your-railway-domain>"
npm run db:migrate
npm run db:seed
Remove-Item Env:DATABASE_URL, Env:APP_URL
```

macOS/Linux:

```bash
DATABASE_URL="postgresql://..." APP_URL="https://<your-domain>" npm run db:migrate
DATABASE_URL="postgresql://..." APP_URL="https://<your-domain>" npm run db:seed
```

The seed creates the `demo@relay.dev` / `demo1234` workspace and points sample HTTP nodes at `APP_URL`. You can skip the seed and use the guest demo button, but the seeded account hint on the login page will not work until it is seeded.

### 4. Verify

- `GET https://<your-domain>/api/health` returns `200` and `{"ok":true,...}`.
- Sign in with `demo@relay.dev` / `demo1234`.
- Open **API health watchdog** and press **Run**. The console should show nodes completing.
- Check the run detail page for persisted node inputs/outputs.
- Optionally run the API smoke test against production:

  ```bash
  RELAY_URL="https://<your-domain>" npm run smoke
  ```

  This mutates the seeded support workflow temporarily and restores it; run it only against the demo workspace.

### Railway logs

You should see both:

```text
[web] ▲ Next.js 16.5.0
[worker] [relay] worker online · concurrency=2
```

If the worker line is missing, confirm the start command is `npm run start:all` and that `concurrently` is installed as a production dependency.

---

## Option B — Vercel + Neon + Railway worker

This is the split deployment described in the architecture: serverless web, separate long-running worker.

### 1. Create the Neon database

1. Create a Neon project.
2. Copy the **pooled** connection string for Vercel.
3. Copy the **direct** (non-pooled) connection string for the worker and for local migrations.

Both strings should include SSL. The app uses `postgres.js` with `prepare: false`, which is compatible with pooled connections.

### 2. Migrate and seed

From the repo, using the **direct** Neon URL:

```powershell
$env:DATABASE_URL="postgresql://...direct..."
$env:APP_URL="https://<your-vercel-domain>"
npm run db:migrate
npm run db:seed
Remove-Item Env:DATABASE_URL, Env:APP_URL
```

You can do this before the Vercel project exists; set `APP_URL` to the final domain you intend to use so seeded HTTP nodes point there.

### 3. Deploy the web app to Vercel

1. Import the private GitHub repo into Vercel.
2. Framework preset: Next.js.
3. Add environment variables:
   - `DATABASE_URL` = Neon **pooled** URL
   - `APP_URL` = production Vercel URL
   - `ENCRYPTION_KEY` = generated key
   - `ALLOW_PRIVATE_HTTP=false`
   - Optional AI variables
4. Deploy.
5. Generate the production domain and update `APP_URL`, then redeploy.

The web app will accept webhooks and manual runs, but runs remain queued until a worker connects to the same database.

### 4. Deploy the worker to Railway

1. In Railway, create a new service from the same GitHub repo.
2. Builder: Dockerfile.
3. **Start Command:** `npm run worker`
4. **Healthcheck:** disable/empty (the worker exposes no HTTP port).
5. Do not generate a public domain.
6. Variables:
   - `DATABASE_URL` = Neon **direct** URL (or pooled URL; direct is preferred for a long-lived worker)
   - `APP_URL` = the Vercel production URL
   - `ENCRYPTION_KEY` = the same key as Vercel
   - `ALLOW_PRIVATE_HTTP=false`
   - Optional AI variables
   - `WORKER_CONCURRENCY`
7. Deploy and check the logs for:

   ```text
   [relay] worker online · concurrency=2
   ```

The worker also runs the cron scheduler and the stuck-run reaper.

### 5. Verify

- `/api/health` on Vercel returns 200.
- A manual run from the web UI moves to `running` and then `success`.
- A webhook run works (workflow must be active).
- The run console receives SSE events.
- The worker logs show claims.

---

## CI vs deployment

GitHub Actions runs lint, typecheck, tests, migrations/seed against a disposable Postgres service, and a production build. It **does not deploy**. Deployment is a separate deliberate step because the project needs a database, secrets, and a long-running worker.

If you later add a deploy workflow, keep the worker out of serverless crons; use a long-running host or a dedicated worker service.

---

## Secrets and operations

- **Key rotation:** changing `ENCRYPTION_KEY` makes existing credentials unreadable. Plan a re-entry step.
- **Backups:** use the database provider's backups. The queue is state; losing `runs` loses history.
- **Migrations:** run once per schema change, against the production database, before starting a new web/worker version. Do not run migrations from multiple web replicas concurrently without a migration lock.
- **Scheduler:** one scheduler is enough. If you run multiple workers, row locks keep claims correct but scheduler ticks are duplicated; use a worker replica count of 1 for this scope.
- **Logs:** Railway/Vercel logs are the operational surface. The app deliberately writes worker events to `run_events` for user-facing history.
- **Private repo:** deployments can access a private repo, but recruiters cannot browse it. For a portfolio, make it public when you are ready.
- **Plain HTTP:** session cookies are `Secure` in production. If you self-host over plain HTTP (not recommended), set `COOKIE_SECURE=false`; otherwise login will succeed but the browser will not send the cookie.

---

## Troubleshooting

| Symptom                                               | Likely cause                                               | Fix                                                               |
| ----------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- |
| `/api/health` returns 503                             | `DATABASE_URL` wrong, DB asleep, or migrations not applied | Check the provider connection string and run `npm run db:migrate` |
| Runs stay `queued`                                    | Worker not running, or it points at a different database   | Check worker logs and `DATABASE_URL` on both services             |
| `demo@relay.dev` login fails                          | Demo seed not run                                          | Run `npm run db:seed` against the production DB                   |
| Webhook returns 404                                   | Workflow is draft/paused, or token is wrong                | Activate the workflow and copy the URL from the builder           |
| Webhook returns 401                                   | Secret configured but missing/wrong header                 | Send `x-relay-secret` with the configured value                   |
| AI node says simulated                                | No `AI_API_KEY`                                            | Set the key and provider variables, then rerun                    |
| HTTP nodes fail in production with private URL errors | `ALLOW_PRIVATE_HTTP=false` and the URL is local/private    | Use a public endpoint; keep private HTTP disabled in production   |
| Docker container starts but worker line missing       | Start command only runs `npm start`                        | Use `npm run start:all` for Option A                              |
| Build succeeds but page errors on DB                  | Schema not migrated or wrong DB                            | Migrate first, then redeploy                                      |

---

## Rollback

1. Redeploy the previous Git commit.
2. Database migrations are additive and checked in; review the migration before reverting if it changed data.
3. If a credential key was rotated, old ciphertext cannot be decrypted; this is by design.

---

## Private-repo checklist

- [ ] Railway/Vercel GitHub app has access to `Pardhu2329/Relay`
- [ ] `ENCRYPTION_KEY` generated and stored securely
- [ ] Production database migrated
- [ ] Demo seeded (optional but recommended)
- [ ] `APP_URL` matches the deployed domain
- [ ] Worker running and logging claims
- [ ] `/api/health` returns 200
- [ ] Manual run completes end-to-end
- [ ] Webhook secret behavior verified
- [ ] Repo made public later if it will be linked on a resume
