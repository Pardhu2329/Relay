import { ArrowRight, ArrowUpRight, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArchitectureDiagram } from "@/components/architecture-diagram";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Architecture notes",
  description:
    "How Relay executes workflows: graph validation, Postgres-backed queueing, retries, SSE telemetry, credential encryption, and the trade-offs behind them.",
};

const toc = [
  { href: "#overview", label: "Overview" },
  { href: "#lifecycle", label: "Request lifecycle" },
  { href: "#execution", label: "Execution engine" },
  { href: "#queue", label: "Queueing & scheduling" },
  { href: "#data", label: "Data model" },
  { href: "#security", label: "Security" },
  { href: "#tradeoffs", label: "Trade-offs" },
  { href: "#next", label: "What's next" },
];

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-[#080a0b]">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
          {title}
        </span>
        <span className="flex gap-1">
          <span className="size-1.5 rounded-full bg-[#343b40]" />
          <span className="size-1.5 rounded-full bg-[#343b40]" />
          <span className="size-1.5 rounded-full bg-[#343b40]" />
        </span>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[10.5px] leading-[1.85] text-[#b9c4bc]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function ArchitecturePage() {
  return (
    <div className="min-h-screen">
      <SiteNav />
      <main>
        <section className="relative overflow-hidden border-b border-line">
          <div className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_60%_60%_at_30%_0%,black,transparent)]" />
          <div className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
            <p className="mono-label">Engineering notes</p>
            <h1 className="mt-3 max-w-[17ch] text-[clamp(2.4rem,5vw,3.8rem)] font-semibold leading-[1.02] tracking-[-0.05em] text-balance">
              A workflow engine you can <span className="text-lime">explain.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-[14px] leading-[1.75] text-muted">
              Relay is deliberately small: one database, one web process, one worker process. The
              interesting parts are the guarantees at the boundaries — validation, atomic claims,
              retries, payload limits, and a trail that survives the process that wrote it.
            </p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {[
                "Next.js 16",
                "React 19",
                "Postgres 17",
                "Drizzle ORM",
                "React Flow",
                "TypeScript",
                "SSE",
                "AES-256-GCM",
                "Vitest",
              ].map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-muted"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[190px_1fr] lg:gap-16">
          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <p className="mono-label">Contents</p>
              <nav className="mt-3 space-y-1.5 border-l border-line pl-3">
                {toc.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="block text-[11.5px] text-faint transition-colors hover:text-ink"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <div className="mt-6 rounded-lg border border-line bg-panel p-3">
                <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                  Try it
                </p>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                  The demo provisions sample data and a real worker trail.
                </p>
                <Link
                  href="/login"
                  className="mt-2 inline-flex items-center gap-1 text-[10.5px] text-lime hover:underline"
                >
                  Open live demo <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          </aside>

          <article className="prose-relay min-w-0">
            <section id="overview" className="scroll-mt-24">
              <h2>Overview</h2>
              <p>
                A workflow is a directed acyclic graph of typed nodes. The graph is stored as JSONB
                beside its metadata, but execution never trusts that JSON. Every save runs the same
                structural validator the worker uses: exactly one trigger, no cycles, no orphan
                nodes, valid condition handles, and parseable cron schedules.
              </p>
              <ArchitectureDiagram />
              <p className="mt-4">
                The web process never executes user workflows. It validates graphs, writes queue
                rows, and streams events. A separate worker owns execution, which keeps long
                requests, retries, and sandboxed code out of the request path.
              </p>
            </section>

            <section id="lifecycle" className="scroll-mt-24">
              <h2>Request lifecycle</h2>
              <ol>
                <li>
                  The builder serializes React Flow nodes and edges into a typed graph, validates it
                  client-side, then <code>PATCH /api/workflows/:id</code>.
                </li>
                <li>
                  The route validates with Zod and the shared graph rules, ensures a webhook token,
                  and synchronizes the schedule row. Graph and trigger metadata commit together from
                  the app&apos;s perspective.
                </li>
                <li>
                  A manual run, active webhook, or due schedule inserts a <code>runs</code> row with
                  status <code>queued</code>. It does not execute inline.
                </li>
                <li>
                  A worker claims exactly one row using <code>FOR UPDATE SKIP LOCKED</code>, marks
                  it running, and creates a <code>node_runs</code> row per graph node.
                </li>
                <li>
                  Nodes execute in topological order. Every transition is written to{" "}
                  <code>run_events</code>; the builder consumes those rows through an SSE endpoint.
                </li>
              </ol>
            </section>

            <section id="execution" className="scroll-mt-24">
              <h2>Execution engine</h2>
              <p>
                Condition nodes do not fork OS-level execution. They simply activate one set of
                outgoing edges. A node with no active incoming edge is marked skipped, which gives
                the UI an honest picture of the path that was and was not taken.
              </p>
              <CodeBlock
                title="lib/engine/execute.ts · simplified"
                code={`for (const node of topologicalOrder(graph)) {
  const incoming = activeEdges.filter((edge) => edge.target === node.id)
  if (node.id !== trigger.id && incoming.length === 0) {
    await markSkipped(node, "Branch was not taken")
    continue
  }

  const input = resolveInput(incoming, outputs)
  const result = await withRetries(() =>
    executeNode({ node, input, outputs, services })
  )

  outputs.set(node.id, result.output)
  activateOutgoing(node, result.branch)
}`}
              />
              <p>
                Templates are resolved recursively before node execution.{" "}
                <code>{"{{ input.body.email }}"}</code> reads the immediate input;{" "}
                <code>{"{{ steps.checkLead.body.score }}"}</code> reads an upstream node&apos;s
                output. A full-string template returns the raw value, so objects can flow through
                HTTP bodies without double encoding.
              </p>
              <p>
                HTTP and AI nodes support up to five attempts with exponential backoff (200ms,
                400ms, 800ms…). Attempts are persisted on the node run, not just logged. A failed
                node stops the run; downstream nodes are marked skipped and the run error is stored.
              </p>
            </section>

            <section id="queue" className="scroll-mt-24">
              <h2>Queueing &amp; scheduling</h2>
              <p>
                There is no Redis. The queue is a status column with a partial access pattern and
                the right indexes. Postgres row locks make the claim atomic across any number of
                workers.
              </p>
              <CodeBlock
                title="lib/queue.ts"
                code={`UPDATE runs
SET status = 'running', started_at = now()
WHERE id = (
  SELECT id
  FROM runs
  WHERE status = 'queued'
  ORDER BY created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, workflow_id;`}
              />
              <p>
                The scheduler runs every 15 seconds. It locks due schedule rows with{" "}
                <code>SKIP LOCKED</code>, computes the next run in the configured timezone, advances
                <code> next_run_at</code>, and enqueues exactly one run. If the service was down, it
                does not replay a backlog of missed windows — it advances to the next future
                occurrence.
              </p>
              <p>
                A reaper marks runs stuck in <code>running</code> for more than 15 minutes as
                failed. This is a safety net, not a substitute for proper timeouts: each HTTP node
                has its own timeout and each code node has a 2-second VM timeout.
              </p>
            </section>

            <section id="data" className="scroll-mt-24">
              <h2>Data model</h2>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-black/20 font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint">
                    <tr>
                      <th className="px-3 py-2.5">table</th>
                      <th className="px-3 py-2.5">purpose</th>
                      <th className="px-3 py-2.5">important detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-muted">
                    {[
                      ["users", "Accounts and password hashes", "scrypt, per-user salts"],
                      ["sessions", "Opaque session tokens", "SHA-256 hashed at rest"],
                      ["workflows", "Graph + metadata", "webhook token unique index"],
                      ["schedules", "Cron state", "next_run_at indexed for due scans"],
                      ["credentials", "Encrypted auth values", "AES-256-GCM, write-only API"],
                      ["runs", "Execution envelope", "status + created_at index for claims"],
                      ["node_runs", "Per-step state", "unique (run_id, node_id)"],
                      ["run_events", "Append-only telemetry", "bigserial id, SSE cursor"],
                    ].map((row) => (
                      <tr key={row[0]}>
                        <td className="px-3 py-2.5 font-mono text-[10px] text-ink">{row[0]}</td>
                        <td className="px-3 py-2.5">{row[1]}</td>
                        <td className="px-3 py-2.5 font-mono text-[9.5px] text-faint">{row[2]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Payloads are clipped recursively before persistence (strings, array length, depth,
                circular references). Run payloads are capped at 256KB at ingestion. That means a
                rogue webhook cannot quietly bloat the database.
              </p>
            </section>

            <section id="security" className="scroll-mt-24">
              <h2>Security decisions</h2>
              <ul>
                <li>
                  <strong className="text-ink">Sessions:</strong> random 32-byte tokens, only the
                  SHA-256 hash stored, httpOnly + SameSite=Lax cookies, 30-day expiry.
                </li>
                <li>
                  <strong className="text-ink">Credentials:</strong> encrypted with AES-256-GCM
                  before insert. The API never returns plaintext; the worker decrypts per execution
                  and injects headers at the network boundary.
                </li>
                <li>
                  <strong className="text-ink">SSRF:</strong> HTTP nodes validate protocol, block
                  embedded credentials, resolve hostnames, reject private/link-local ranges, and
                  re-validate every redirect. Cloud metadata endpoints are always blocked.{" "}
                  <code>ALLOW_PRIVATE_HTTP</code> exists only for local demo use.
                </li>
                <li>
                  <strong className="text-ink">Webhook secrets:</strong> optional shared secret
                  compared in constant time, accepted via header only (never logged into payloads).
                </li>
                <li>
                  <strong className="text-ink">Rate limits:</strong> in-memory fixed windows on
                  auth, demo provisioning, webhooks, manual runs, and credential changes. For
                  multi-instance deployments this should move to Postgres/Redis.
                </li>
              </ul>
              <div className="rounded-lg border border-amber/20 bg-amber/[0.05] p-3.5">
                <p className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium text-amber">
                  <TriangleAlert className="size-3.5" /> Honest limitation
                </p>
                <p className="text-[11px] leading-relaxed text-muted">
                  The Code node uses Node&apos;s <code>vm</code> module with a timeout and no{" "}
                  <code>require</code>/<code>process</code>, but <code>vm</code> is not a hard
                  security boundary. A production version should run user JavaScript in an isolated
                  process or container (for example isolated-vm, gVisor, or Firecracker).
                </p>
              </div>
            </section>

            <section id="tradeoffs" className="scroll-mt-24">
              <h2>Trade-offs</h2>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-black/20 font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint">
                    <tr>
                      <th className="px-3 py-2.5">choice</th>
                      <th className="px-3 py-2.5">benefit</th>
                      <th className="px-3 py-2.5">cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-muted">
                    {[
                      [
                        "Postgres queue",
                        "One dependency, transactional state",
                        "Polling adds ~1s latency",
                      ],
                      ["Single worker pool", "Simple failure model", "No per-tenant isolation yet"],
                      [
                        "Delay blocks a slot",
                        "No delayed-job scheduler to build",
                        "Long waits waste concurrency",
                      ],
                      [
                        "SSE from events table",
                        "Replayable + survives reload",
                        "One DB read per poll",
                      ],
                      [
                        "Shared guest demo",
                        "Zero-friction recruiter demo",
                        "Guest data must be cleaned up",
                      ],
                    ].map((row) => (
                      <tr key={row[0]}>
                        <td className="px-3 py-2.5 font-medium text-ink">{row[0]}</td>
                        <td className="px-3 py-2.5">{row[1]}</td>
                        <td className="px-3 py-2.5">{row[2]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="next" className="scroll-mt-24">
              <h2>What I&apos;d build next</h2>
              <ul>
                <li>Idempotency keys for webhook retries and duplicate delivery protection.</li>
                <li>Cancellation and resume-from-failed-node with a persisted execution cursor.</li>
                <li>Dead-letter queue and alerting on repeated failures.</li>
                <li>
                  Workspaces, roles, and Postgres row-level security for real multi-tenant use.
                </li>
                <li>OpenTelemetry spans for each node, exported to an OTLP endpoint.</li>
                <li>
                  A Playwright suite that runs a workflow end-to-end against a disposable database.
                </li>
              </ul>

              <div className="mt-10 flex flex-col gap-3 rounded-xl border border-lime/15 bg-lime/[0.03] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[14px] font-medium text-ink">See the guarantees in action.</p>
                  <p className="mt-1 text-[11.5px] text-faint">
                    A guest workspace includes sample data and a live run trail.
                  </p>
                </div>
                <Link href="/login" className={buttonVariants({ variant: "primary", size: "md" })}>
                  Open the demo <ArrowRight className="size-4" />
                </Link>
              </div>
            </section>

            <p className="mt-10 flex items-center gap-2 border-t border-line pt-5 text-[10px] text-faint">
              <ShieldCheck className="size-3.5 text-lime" />
              Written against the actual implementation — see{" "}
              <Link href="/architecture" className="text-muted underline">
                lib/engine
              </Link>{" "}
              and <code>README.md</code> in the repository.
            </p>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
