import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Clock3,
  ExternalLink,
  XCircle,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { JsonView } from "@/components/json-view";
import { NodeIcon } from "@/components/node-icon";
import { RetryRunButton, RunAutoRefresh, RunQueuedHint } from "@/components/run-actions";
import { RunStatusBadge, TriggerBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { getSession } from "@/lib/auth";
import { getRunDetail } from "@/lib/db/queries";
import { isTriggerType, nodeDefinition } from "@/lib/nodes";
import type { NodeRunStatus } from "@/lib/types";
import { cn, formatDate, formatDuration } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Run detail",
};

export const dynamic = "force-dynamic";

function statusIcon(status: NodeRunStatus) {
  if (status === "success") return <CheckCircle2 className="size-3.5 text-success" />;
  if (status === "failed") return <XCircle className="size-3.5 text-danger" />;
  if (status === "running") return <span className="size-2.5 rounded-full bg-lime pulse-dot" />;
  if (status === "skipped") return <CircleDashed className="size-3.5 text-faint" />;
  return <CircleDashed className="size-3.5 text-faint" />;
}

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) redirect("/login");

  const { id } = await params;
  const detail = await getRunDetail(id, user.id);
  if (!detail) notFound();

  const { run, nodeRuns, events } = detail;
  const sortedNodes = [...nodeRuns].sort((a, b) => {
    const left = a.startedAt ? new Date(a.startedAt).getTime() : Number.POSITIVE_INFINITY;
    const right = b.startedAt ? new Date(b.startedAt).getTime() : Number.POSITIVE_INFINITY;
    return left - right;
  });

  const failedNode = nodeRuns.find((node) => node.status === "failed");
  const active = run.status === "queued" || run.status === "running";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/runs"
          className="inline-flex items-center gap-1.5 text-[11.5px] text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" /> All runs
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-[10.5px] text-faint">run {run.id.slice(0, 8)}</span>
        <CopyButton value={run.id} label="Copy run id" />
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <RunStatusBadge status={run.status} />
            <RunAutoRefresh status={run.status} />
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
              {formatDate(run.createdAt)}
            </span>
          </div>
          <h1 className="mt-3 text-[26px] font-semibold tracking-[-0.04em] text-ink sm:text-[30px]">
            {run.workflowName}
          </h1>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
            {run.status === "failed"
              ? (run.error ?? "The run failed.")
              : run.status === "success"
                ? "Every step completed. Open a node to inspect its input and output."
                : run.status === "queued"
                  ? "The run is queued and waiting for a worker to claim it."
                  : "The worker is executing this run. This page refreshes automatically."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/workflows/${run.workflowId}`}
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            Open workflow <ExternalLink className="size-3.5" />
          </Link>
          <RetryRunButton runId={run.id} disabled={active} />
        </div>
      </div>

      {run.status === "queued" ? <RunQueuedHint status={run.status} /> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          {
            label: "duration",
            value: formatDuration(run.durationMs),
            icon: <Clock3 className="size-3.5" />,
          },
          {
            label: "trigger",
            value: <TriggerBadge trigger={run.trigger} />,
            icon: null,
          },
          {
            label: "started",
            value: run.startedAt
              ? formatDate(run.startedAt, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "—",
            icon: null,
          },
          {
            label: "nodes",
            value: `${nodeRuns.filter((node) => node.status === "success").length}/${nodeRuns.length} succeeded`,
            icon: null,
          },
        ].map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
              {stat.icon}
              {stat.label}
            </p>
            <div className="mt-1.5 text-[13px] font-medium text-ink">{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <p className="text-[13px] font-medium text-ink">Node timeline</p>
              <p className="mt-0.5 text-[11px] text-faint">
                Ordered by execution. Expand a step for payloads.
              </p>
            </div>
            {failedNode ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-danger/20 bg-danger/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-danger">
                <AlertCircle className="size-3" /> failed at {failedNode.nodeName}
              </span>
            ) : null}
          </div>

          <div className="p-4">
            {sortedNodes.map((node, index) => {
              const definition = nodeDefinition(node.nodeType);
              const triggerNode = isTriggerType(node.nodeType);
              return (
                <div key={node.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {index < sortedNodes.length - 1 ? (
                    <span className="absolute left-[15px] top-7 h-[calc(100%-12px)] w-px bg-line" />
                  ) : null}
                  <div
                    className={cn(
                      "relative z-10 grid size-8 shrink-0 place-items-center rounded-lg border bg-panel",
                      node.status === "failed"
                        ? "border-danger/30 text-danger"
                        : node.status === "success"
                          ? "border-success/20 text-success"
                          : "border-line text-faint",
                    )}
                  >
                    {node.status === "running" ? (
                      <span className="size-2 rounded-full bg-lime pulse-dot" />
                    ) : (
                      statusIcon(node.status)
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <details className="group rounded-lg border border-line bg-black/10 open:bg-black/15">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5">
                        <span
                          className="grid size-6 shrink-0 place-items-center rounded border"
                          style={{
                            color: definition.color,
                            borderColor: `${definition.color}25`,
                            background: `${definition.color}10`,
                          }}
                        >
                          <NodeIcon type={node.nodeType} className="size-3" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-medium text-ink">
                            {node.nodeName}
                          </p>
                          <p className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint">
                            {definition.label}
                            {triggerNode ? " · trigger" : ""}
                            {node.attempt > 1 ? ` · attempt ${node.attempt}` : ""}
                          </p>
                        </div>
                        <span className="font-mono text-[9.5px] text-faint">
                          {node.status === "skipped" ? "skipped" : formatDuration(node.durationMs)}
                        </span>
                        <ChevronDown className="size-3.5 text-faint transition-transform group-open:rotate-180" />
                      </summary>

                      <div className="space-y-3 border-t border-line px-3 py-3">
                        {node.error ? (
                          <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-danger">
                            <XCircle className="mt-0.5 size-3 shrink-0" />
                            {node.error}
                          </div>
                        ) : null}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <JsonView
                            label="input"
                            value={node.input}
                            maxHeight="max-h-60"
                            className="text-[10.5px]"
                          />
                          <JsonView
                            label="output"
                            value={node.output}
                            maxHeight="max-h-60"
                            className="text-[10.5px]"
                          />
                        </div>
                      </div>
                    </details>
                  </div>
                </div>
              );
            })}
            {sortedNodes.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-faint">
                Node records will appear when the worker picks up the run.
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-medium text-ink">Run output</p>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                persisted
              </span>
            </div>
            <JsonView value={run.output} className="mt-3" maxHeight="max-h-80" />
          </div>

          <div className="card p-4">
            <p className="text-[13px] font-medium text-ink">Run input</p>
            <JsonView value={run.input} className="mt-3" maxHeight="max-h-64" />
          </div>

          {run.error ? (
            <div className="rounded-xl border border-danger/25 bg-danger/[0.05] p-4">
              <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-danger">
                <AlertCircle className="size-3" /> terminal error
              </p>
              <p className="mt-2 text-[11.5px] leading-relaxed text-danger/90">{run.error}</p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div>
            <p className="text-[13px] font-medium text-ink">Execution log</p>
            <p className="mt-0.5 text-[11px] text-faint">
              {events.length} event{events.length === 1 ? "" : "s"} persisted by the worker
            </p>
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            <span className="size-1.5 rounded-full bg-lime" /> SSE-ready
          </span>
        </div>
        <div className="max-h-96 overflow-y-auto bg-[#080a0b] p-4 font-mono text-[10.5px] leading-[1.8]">
          {events.length > 0 ? (
            events.map((event) => (
              <div key={event.id} className="flex gap-2.5">
                <span className="shrink-0 text-faint/70">
                  {new Date(event.createdAt).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: false,
                  })}
                </span>
                <span
                  className={cn(
                    "shrink-0 uppercase",
                    event.level === "error"
                      ? "text-danger"
                      : event.level === "warn"
                        ? "text-amber"
                        : "text-lime/80",
                  )}
                >
                  {event.level}
                </span>
                <span className="text-muted">{event.message}</span>
                <span className="ml-auto hidden shrink-0 text-faint/60 sm:block">{event.type}</span>
              </div>
            ))
          ) : (
            <p className="text-faint">No events recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
