import { Activity, ArrowRight, CheckCircle2, Clock3, Plus, Timer, Workflow } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NodeIcon } from "@/components/node-icon";
import { PageHeader } from "@/components/page-header";
import { RunMix } from "@/components/run-mix";
import { RunRows } from "@/components/run-rows";
import { RunsChart } from "@/components/runs-chart";
import { StatCard } from "@/components/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/auth";
import { getDashboardData } from "@/lib/db/queries";
import { isTriggerType, nodeDefinition } from "@/lib/nodes";
import { cn, formatDuration, formatPercent, greeting, initials } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Overview",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const data = await getDashboardData(user.id);
  const { stats, chart, workflows, recentRuns } = data;
  const firstName = user.name.split(" ")[0] || "there";
  const activeWorkflows = workflows.filter((workflow) => workflow.status === "active");
  const successes = chart.reduce((sum, point) => sum + point.success, 0);
  const failures = chart.reduce((sum, point) => sum + point.failed, 0);
  const running = recentRuns.filter(
    (run) => run.status === "running" || run.status === "queued",
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title={`${greeting()}, ${firstName}.`}
        description="The state of your automation workspace — queued runs, live branches, and the trail behind them."
        actions={
          <>
            <Link href="/runs" className={buttonVariants({ variant: "secondary", size: "md" })}>
              All runs
            </Link>
            <Link
              href="/workflows?new=1"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Plus className="size-4" /> New workflow
            </Link>
          </>
        }
      />

      {stats.totalRuns === 0 ? (
        <div className="relative overflow-hidden rounded-xl border border-lime/20 bg-lime/[0.035] p-5">
          <div className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(ellipse_at_top_right,rgba(201,242,107,0.1),transparent_65%)]" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-lime/20 bg-lime/10 text-lime">
                <Activity className="size-4.5" />
              </span>
              <div>
                <p className="text-[14px] font-medium text-ink">Your workspace is ready to run</p>
                <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
                  Open the starter workflow, hit run, and watch the execution trail. Or start from a
                  template with webhooks, schedules, and branches.
                </p>
              </div>
            </div>
            <Link
              href="/workflows"
              className={buttonVariants({ variant: "primary", size: "md", className: "shrink-0" })}
            >
              Open workflows <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <StatCard
          label="Runs · 30 days"
          value={stats.totalRuns}
          hint={`${workflows.length} workflow${workflows.length === 1 ? "" : "s"} in this workspace`}
          icon={<Activity className="size-4" />}
          accent="lime"
        />
        <StatCard
          label="Success rate"
          value={formatPercent(stats.successRate, 0)}
          hint={`${stats.failedRuns} failed run${stats.failedRuns === 1 ? "" : "s"}`}
          icon={<CheckCircle2 className="size-4" />}
          accent="sky"
        />
        <StatCard
          label="Avg duration"
          value={formatDuration(stats.avgDurationMs)}
          hint="Completed runs only"
          icon={<Timer className="size-4" />}
          accent="violet"
        />
        <StatCard
          label="Active workflows"
          value={stats.activeWorkflows}
          hint="Webhook or cron enabled"
          icon={<Workflow className="size-4" />}
          accent="amber"
        />
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.6fr_1fr]">
        <RunsChart data={chart} />
        <RunMix
          success={successes}
          failed={failures}
          running={running}
          activeWorkflows={activeWorkflows.length}
        />
      </div>

      <div className="grid gap-3.5 xl:grid-cols-[1.6fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <p className="text-[13px] font-medium text-ink">Recent runs</p>
              <p className="mt-0.5 text-[11px] text-faint">
                Newest executions across all workflows
              </p>
            </div>
            <Link
              href="/runs"
              className="group flex items-center gap-1 text-[11.5px] text-muted transition-colors hover:text-ink"
            >
              View all
              <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          {recentRuns.length > 0 ? (
            <RunRows runs={recentRuns} />
          ) : (
            <div className="px-5 py-12 text-center">
              <Clock3 className="mx-auto size-5 text-faint" />
              <p className="mt-3 text-[13px] text-ink">No runs yet</p>
              <p className="mt-1 text-[11.5px] text-faint">
                Open a workflow and run it to create the first trail.
              </p>
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <p className="text-[13px] font-medium text-ink">Active workflows</p>
              <p className="mt-0.5 text-[11px] text-faint">Ready for traffic</p>
            </div>
            <Link
              href="/workflows"
              className="text-[11.5px] text-muted transition-colors hover:text-ink"
            >
              Manage
            </Link>
          </div>
          {activeWorkflows.length > 0 ? (
            <div>
              {activeWorkflows.slice(0, 4).map((workflow) => {
                const trigger = workflow.graph.nodes.find((node) => isTriggerType(node.type));
                return (
                  <Link
                    key={workflow.id}
                    href={`/workflows/${workflow.id}`}
                    className="group flex items-center gap-3 border-b border-line/70 px-4 py-3.5 last:border-b-0 hover:bg-white/[0.025]"
                  >
                    <span className="grid size-8 place-items-center rounded-lg border border-line bg-raised text-muted group-hover:text-lime">
                      {trigger ? (
                        <NodeIcon type={trigger.type} />
                      ) : (
                        <Workflow className="size-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-ink">{workflow.name}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-faint">
                        {trigger ? nodeDefinition(trigger.type).label : "No trigger"} ·{" "}
                        {workflow.runCount} runs
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={cn(
                          "font-mono text-[10.5px]",
                          (workflow.successRate ?? 0) >= 90 ? "text-lime" : "text-amber",
                        )}
                      >
                        {formatPercent(workflow.successRate)}
                      </p>
                      <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-faint">
                        success
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="px-5 py-10 text-center">
              <span className="mx-auto grid size-9 place-items-center rounded-full border border-line bg-raised">
                <Workflow className="size-4 text-faint" />
              </span>
              <p className="mt-3 text-[12.5px] text-ink">Nothing active yet</p>
              <p className="mt-1 text-[11px] text-faint">
                Activate a workflow to enable its webhook or schedule.
              </p>
              <Link
                href="/workflows"
                className="mt-4 inline-flex items-center gap-1 text-[11.5px] text-lime hover:underline"
              >
                Go to workflows <ArrowRight className="size-3" />
              </Link>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-line px-4 py-3">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
              workspace
            </span>
            <span className="flex items-center gap-2 text-[10.5px] text-muted">
              <span className="grid size-5 place-items-center rounded-full bg-white/[0.06] font-mono text-[8px]">
                {initials(user.name)}
              </span>
              {user.email}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
