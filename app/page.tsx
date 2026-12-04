import {
  ArrowRight,
  Bot,
  Braces,
  Check,
  ChevronRight,
  Clock3,
  Database,
  GitBranch,
  Globe2,
  MousePointerClick,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  Webhook,
  Workflow,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { DemoButton } from "@/components/demo-button";
import { HeroCanvas } from "@/components/landing/hero-canvas";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const features = [
  {
    icon: Workflow,
    title: "A canvas that stays readable",
    body: "Drag nodes, wire branches, and keep the whole graph legible. Condition nodes expose true and false handles instead of hiding routing in config.",
    detail: "react flow · typed graph · keyboard delete",
    accent: "border-lime/15 bg-lime/10 text-lime",
  },
  {
    icon: Database,
    title: "Postgres is the queue",
    body: "Queued runs are claimed atomically with FOR UPDATE SKIP LOCKED. No Redis, no extra broker, no split-brain between your data and your jobs.",
    detail: "1 dependency · ACID · worker pool",
    accent: "border-sky/15 bg-sky/10 text-sky",
  },
  {
    icon: RotateCcw,
    title: "Failure is a first-class state",
    body: "Per-step retries back off exponentially. Every attempt, error, and payload is persisted so you can explain exactly what happened.",
    detail: "retry caps · backoff · persisted attempts",
    accent: "border-amber/15 bg-amber/10 text-amber",
  },
  {
    icon: Radio,
    title: "Live, not “refresh”",
    body: "Server-sent events stream node transitions to the builder while the worker executes. The run console is the source of truth, not a log file.",
    detail: "SSE · heartbeat · run events table",
    accent: "border-rose/15 bg-rose/10 text-rose",
  },
  {
    icon: ShieldCheck,
    title: "Secrets stay secret",
    body: "Credentials are encrypted with AES-256-GCM before they touch the database. HTTP nodes receive auth headers at execution time only.",
    detail: "envelope encryption · ownership checks",
    accent: "border-violet/15 bg-violet/10 text-violet",
  },
  {
    icon: Bot,
    title: "AI without the lock-in",
    body: "The AI node speaks the OpenAI-compatible protocol, so OpenAI, Groq, OpenRouter, or local Ollama all work. No key? It runs in clearly labeled simulated mode.",
    detail: "provider-agnostic · simulated fallback",
    accent: "border-lime/15 bg-lime/10 text-lime",
  },
];

const nodeChips = [
  { icon: MousePointerClick, label: "Manual", color: "text-sky" },
  { icon: Webhook, label: "Webhook", color: "text-sky" },
  { icon: Clock3, label: "Schedule", color: "text-sky" },
  { icon: Globe2, label: "HTTP", color: "text-[#93c5fd]" },
  { icon: Braces, label: "Code", color: "text-amber" },
  { icon: GitBranch, label: "Condition", color: "text-rose" },
  { icon: Sparkles, label: "AI", color: "text-violet" },
  { icon: Timer, label: "Wait", color: "text-muted" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden">
      <SiteNav />
      <main>
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 bg-radial-fade" />
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />

          <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-5 pb-16 pt-16 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:pb-24 lg:pt-24">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.13em] text-muted animate-rise">
                <span className="size-1.5 rounded-full bg-lime pulse-dot" />
                Open-source workflow automation
              </div>

              <h1 className="mt-6 max-w-[13ch] text-[clamp(2.9rem,6.2vw,4.9rem)] font-semibold leading-[0.97] tracking-[-0.055em] text-balance animate-rise delay-1">
                Automation that <span className="text-lime">shows its work.</span>
              </h1>

              <p className="mt-6 max-w-[48ch] text-[15px] leading-[1.7] text-muted animate-rise delay-2">
                Relay is a visual workflow studio with a Postgres-backed execution engine. Compose a
                flow, run it, and watch every branch, retry, and payload in real time — not after
                the fact.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center animate-rise delay-3">
                <DemoButton label="Launch live demo" size="lg" />
                <Link
                  href="/architecture"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "group",
                  })}
                >
                  Read the architecture
                  <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] text-faint animate-rise delay-4">
                <li className="flex items-center gap-1.5">
                  <Check className="size-3 text-lime" /> Sample data included
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="size-3 text-lime" /> No queue service required
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="size-3 text-lime" /> One-click guest workspace
                </li>
              </ul>
            </div>

            <div className="relative animate-rise delay-2">
              <HeroCanvas />
            </div>
          </div>

          <div className="relative border-y border-line bg-panel/30">
            <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-line/70 px-5 sm:px-8 md:grid-cols-4">
              {[
                { value: "8", label: "node primitives", hint: "triggers → logic → actions" },
                { value: "1", label: "infra dependency", hint: "Postgres does the queueing" },
                { value: "0", label: "extra brokers", hint: "no Redis, no SQS" },
                { value: "100%", label: "steps observable", hint: "node-level inputs & outputs" },
              ].map((stat) => (
                <div key={stat.label} className="px-4 py-6 first:pl-0 last:pr-0 sm:px-6">
                  <p className="text-2xl font-semibold tracking-[-0.04em] text-ink">{stat.value}</p>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                    {stat.label}
                  </p>
                  <p className="mt-1 font-mono text-[9.5px] text-faint">{stat.hint}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 px-5 py-24 sm:px-8">
          <div className="mx-auto max-w-6xl">
            <div className="max-w-2xl">
              <p className="mono-label">Built for operators</p>
              <h2 className="mt-3 text-[clamp(1.9rem,4vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-balance">
                A small studio with <span className="text-muted">serious internals.</span>
              </h2>
              <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-muted">
                Every feature earns its place in the execution path: the builder, the queue, the
                retries, and the trail. No dashboard theatre.
              </p>
            </div>

            <div className="mt-12 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {features.map((feature, index) => (
                <div
                  key={feature.title}
                  className="group relative rounded-xl border border-line bg-panel p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:bg-raised"
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={cn(
                        "grid size-9 place-items-center rounded-lg border",
                        feature.accent,
                      )}
                    >
                      <feature.icon className="size-4" />
                    </span>
                    <span className="font-mono text-[9px] text-faint/70">0{index + 1}</span>
                  </div>
                  <h3 className="mt-5 text-[14.5px] font-medium tracking-[-0.01em] text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-[12.5px] leading-[1.65] text-muted">{feature.body}</p>
                  <p className="mt-5 border-t border-line/70 pt-3 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
                    {feature.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-20 border-y border-line bg-panel/25 px-5 py-24 sm:px-8"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-xl">
                <p className="mono-label">The loop</p>
                <h2 className="mt-3 text-[clamp(1.9rem,4vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.045em]">
                  Compose. Activate. Observe.
                </h2>
              </div>
              <p className="max-w-md text-[13px] leading-relaxed text-muted">
                The same three verbs whether you are testing a branch by hand or running a
                production webhook at 3am.
              </p>
            </div>

            <div className="relative mt-12 grid gap-4 md:grid-cols-3">
              <div className="absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-line via-line-strong to-line md:block" />
              {[
                {
                  number: "01",
                  icon: Workflow,
                  title: "Compose",
                  body: "Start from a template or a blank canvas. Add a trigger, an HTTP call, a condition branch, an AI step, or a small piece of JavaScript.",
                  chip: "visual DAG builder",
                },
                {
                  number: "02",
                  icon: Zap,
                  title: "Activate",
                  body: "Run manually, expose a signed webhook, or commit a timezone-aware cron. Activation is explicit — drafts stay quiet.",
                  chip: "webhook · cron · manual",
                },
                {
                  number: "03",
                  icon: Radio,
                  title: "Observe",
                  body: "Watch each node move from running to succeeded or failed. Open any payload, retry a failed run, and keep the receipt.",
                  chip: "SSE run console",
                },
              ].map((step) => (
                <div
                  key={step.number}
                  className="relative rounded-xl border border-line bg-panel p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid size-9 place-items-center rounded-lg border border-lime/15 bg-lime/10 text-lime">
                      <step.icon className="size-4" />
                    </span>
                    <span className="font-mono text-[10px] text-faint">{step.number}</span>
                  </div>
                  <h3 className="mt-5 text-[15px] font-medium text-ink">{step.title}</h3>
                  <p className="mt-2 text-[12.5px] leading-[1.65] text-muted">{step.body}</p>
                  <span className="mt-5 inline-flex rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
                    {step.chip}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="under-the-hood" className="scroll-mt-20 px-5 py-24 sm:px-8">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
            <div>
              <p className="mono-label">Under the hood</p>
              <h2 className="mt-3 text-[clamp(1.9rem,4vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.045em]">
                The queue is a table.
              </h2>
              <p className="mt-4 max-w-lg text-[13.5px] leading-[1.7] text-muted">
                Most workflow tools bolt a broker onto the side of the database and pay for it in
                operational complexity. Relay uses the transactional guarantees already in Postgres
                — then keeps the execution trail next to the data.
              </p>

              <ul className="mt-7 space-y-3.5">
                {[
                  "Workers claim jobs atomically with FOR UPDATE SKIP LOCKED.",
                  "The scheduler claims due cron rows inside one transaction.",
                  "Node retries use exponential backoff and persist every attempt.",
                  "Run events stream from a table over SSE — no external log stack.",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted"
                  >
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-lime/25 bg-lime/10">
                      <Check className="size-2.5 text-lime" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>

              <Link
                href="/architecture"
                className="group mt-8 inline-flex items-center gap-2 text-[12.5px] font-medium text-ink transition-colors hover:text-lime"
              >
                Read the full architecture notes
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>

            <div className="relative">
              <div className="absolute -inset-6 rounded-3xl bg-[radial-gradient(ellipse_at_center,rgba(201,242,107,0.07),transparent_65%)] blur-xl" />
              <div className="relative overflow-hidden rounded-xl border border-line-strong/70 bg-[#090b0d] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
                <div className="flex items-center gap-2 border-b border-line bg-panel px-4 py-2.5">
                  <span className="size-2 rounded-full bg-[#3a4147]" />
                  <span className="size-2 rounded-full bg-[#3a4147]" />
                  <span className="size-2 rounded-full bg-[#3a4147]" />
                  <span className="ml-2 font-mono text-[9.5px] text-faint">
                    relay / worker · stdout
                  </span>
                  <span className="ml-auto flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-success">
                    <span className="size-1.5 rounded-full bg-success" /> online
                  </span>
                </div>
                <div className="overflow-x-auto p-4 font-mono text-[10.5px] leading-[1.8]">
                  <p className="text-faint">-- the entire queue, in one statement</p>
                  <p className="mt-2">
                    <span className="text-violet">UPDATE</span> runs{" "}
                    <span className="text-violet">SET</span> status ={" "}
                    <span className="text-lime">&apos;running&apos;</span>,
                  </p>
                  <p className="pl-5">started_at = now()</p>
                  <p>
                    <span className="text-violet">WHERE</span> id = (
                  </p>
                  <p className="pl-5">
                    <span className="text-violet">SELECT</span> id{" "}
                    <span className="text-violet">FROM</span> runs
                  </p>
                  <p className="pl-5">
                    <span className="text-violet">WHERE</span> status ={" "}
                    <span className="text-lime">&apos;queued&apos;</span>
                  </p>
                  <p className="pl-5">
                    <span className="text-violet">ORDER BY</span> created_at{" "}
                    <span className="text-violet">FOR UPDATE SKIP LOCKED</span>
                  </p>
                  <p className="pl-5">
                    <span className="text-violet">LIMIT</span> 1
                  </p>
                  <p>
                    ) <span className="text-violet">RETURNING</span> id;
                  </p>
                  <div className="my-3 border-t border-dashed border-line" />
                  <p className="text-faint">[relay] worker 1 claimed run 7f3c…</p>
                  <p>
                    <span className="text-success">✓</span> webhook trigger{" "}
                    <span className="text-faint">12ms</span>
                  </p>
                  <p>
                    <span className="text-success">✓</span> condition{" "}
                    <span className="text-muted">score ≥ 70 → true</span>{" "}
                    <span className="text-faint">31ms</span>
                  </p>
                  <p>
                    <span className="text-success">✓</span> ai qualify lead{" "}
                    <span className="text-faint">812ms</span>
                  </p>
                  <p>
                    <span className="text-success">✓</span> http sync to crm{" "}
                    <span className="text-faint">200 OK · 184ms</span>
                  </p>
                  <p className="mt-2 text-lime">[relay] run succeeded in 1.42s</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-panel/25 px-5 py-16 sm:px-8">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="mono-label">The primitives</p>
                <p className="mt-2 text-[15px] text-ink">
                  Enough to automate something real. Small enough to understand.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {nodeChips.map((chip) => (
                  <span
                    key={chip.label}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted"
                  >
                    <chip.icon className={cn("size-3", chip.color)} />
                    {chip.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="px-5 py-24 sm:px-8">
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-2xl border border-lime/15 bg-panel px-6 py-14 text-center sm:px-12">
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_center,rgba(201,242,107,0.12),transparent_70%)]" />
            <div className="relative">
              <p className="mono-label">Try the whole thing</p>
              <h2 className="mx-auto mt-4 max-w-[18ch] text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.02] tracking-[-0.05em] text-balance">
                Your first workflow is one click away.
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-[13px] leading-relaxed text-muted">
                The demo provisions a fresh guest workspace with four workflows, two weeks of run
                history, and real execution logs. No account, no setup.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <DemoButton label="Open the live demo" size="lg" />
                <Link href="/signup" className={buttonVariants({ variant: "ghost", size: "lg" })}>
                  Create an account
                  <ArrowRight className="size-4" />
                </Link>
              </div>
              <p className="mt-5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">
                Guest data is cleaned up after 7 days
              </p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
