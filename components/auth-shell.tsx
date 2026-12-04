import { Check, GitBranch, Sparkles, Webhook } from "lucide-react";
import Link from "next/link";
import { Logo } from "./logo";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.02fr_0.98fr]">
      <div className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="text-[11.5px] text-faint transition-colors hover:text-ink">
            Back to site
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[380px]">{children}</div>
        </div>
        <p className="text-center font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
          Relay · Next.js 16 · Postgres 17
        </p>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line bg-panel lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_80%)]" />
        <div className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(201,242,107,0.09),transparent_65%)]" />

        <div className="relative px-12 pt-12">
          <p className="mono-label">Why Relay</p>
          <h2 className="mt-4 max-w-[18ch] text-[34px] font-semibold leading-[1.03] tracking-[-0.045em]">
            The work should be <span className="text-lime">visible.</span>
          </h2>
          <p className="mt-4 max-w-md text-[13px] leading-relaxed text-muted">
            A workflow is only as useful as your ability to explain what it did. Relay keeps the
            graph, the queue, and the execution trail in one place.
          </p>
        </div>

        <div className="relative mx-12 my-8">
          <div className="rounded-xl border border-line bg-[#0b0d0f] p-4 shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                lead-router · run #482
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[9px] text-success">
                <span className="size-1.5 rounded-full bg-success" /> succeeded
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {[
                { icon: Webhook, name: "New lead received", time: "12ms", color: "text-sky" },
                { icon: GitBranch, name: "Score ≥ 70?", time: "31ms", color: "text-rose" },
                { icon: Sparkles, name: "Qualify lead", time: "812ms", color: "text-violet" },
                { icon: Check, name: "Sync to CRM", time: "184ms", color: "text-lime" },
              ].map((step) => (
                <div
                  key={step.name}
                  className="flex items-center gap-2.5 rounded-lg border border-line/70 bg-panel px-3 py-2"
                >
                  <step.icon className={`size-3.5 ${step.color}`} />
                  <span className="flex-1 text-[11.5px] text-ink">{step.name}</span>
                  <span className="font-mono text-[9px] text-faint">{step.time}</span>
                  <Check className="size-3 text-success" />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <span className="font-mono text-[9px] text-faint">4 steps · 1.04s</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-lime">
                every payload saved
              </span>
            </div>
          </div>
        </div>

        <div className="relative border-t border-line px-12 py-8">
          <blockquote className="max-w-md text-[13px] leading-relaxed text-muted">
            “The difference between a demo and a system is whether you can answer{" "}
            <span className="text-ink">what happened at step three</span>.”
          </blockquote>
          <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
            Relay engineering notes
          </p>
        </div>
      </div>
    </div>
  );
}
