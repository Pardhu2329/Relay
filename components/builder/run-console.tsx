"use client";

import { ArrowUpRight, Braces, ChevronDown, Clock3, Loader2, Terminal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { JsonView } from "@/components/json-view";
import { NodeIcon } from "@/components/node-icon";
import { RunStatusBadge, TriggerBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { NodeRunStatus } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";
import type { BuilderRun, RelayFlowNode } from "./types";

export function RunConsole({
  open,
  run,
  nodes,
  running,
  onClose,
  onOpenTestInput,
}: {
  open: boolean;
  run: BuilderRun | null;
  nodes: RelayFlowNode[];
  running: boolean;
  onClose: () => void;
  onOpenTestInput: () => void;
}) {
  const [tab, setTab] = useState<"activity" | "output">("activity");
  const [queuedLong, setQueuedLong] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  const events = run?.events ?? [];
  const queued = run?.status === "queued";

  useEffect(() => {
    if (!queued) {
      setQueuedLong(false);
      return;
    }
    const timer = window.setTimeout(() => setQueuedLong(true), 6000);
    return () => window.clearTimeout(timer);
  }, [queued]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: autoscroll when the event count grows
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [events.length]);

  if (!open) return null;

  const stepStatus = (node: RelayFlowNode): NodeRunStatus => node.data.runStatus ?? "pending";

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex h-[286px] flex-col border-t border-line bg-[#0a0c0e]/97 shadow-[0_-30px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-2">
          <Terminal className="size-3.5 text-lime" />
          <span className="text-[11.5px] font-medium text-ink">Run console</span>
          {run ? <RunStatusBadge status={run.status} /> : null}
          {run ? <TriggerBadge trigger={run.trigger} /> : null}
          {run && run.id !== "pending" ? (
            <span className="font-mono text-[9px] text-faint">#{run.id.slice(0, 8)}</span>
          ) : null}
          {run?.durationMs ? (
            <span className="flex items-center gap-1 font-mono text-[9px] text-faint">
              <Clock3 className="size-2.5" /> {formatDuration(run.durationMs)}
            </span>
          ) : null}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <div className="flex rounded-md border border-line bg-black/25 p-0.5">
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={cn(
                "rounded px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.08em] transition-colors",
                tab === "activity" ? "bg-white/[0.08] text-ink" : "text-faint hover:text-muted",
              )}
            >
              activity
            </button>
            <button
              type="button"
              onClick={() => setTab("output")}
              className={cn(
                "rounded px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.08em] transition-colors",
                tab === "output" ? "bg-white/[0.08] text-ink" : "text-faint hover:text-muted",
              )}
            >
              output
            </button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onOpenTestInput}
            title="Edit test payload"
          >
            <Braces className="size-3.5" />
          </Button>
          {run && run.id !== "pending" ? (
            <Link
              href={`/runs/${run.id}`}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "h-7 px-2 text-[10px]",
              })}
            >
              Details <ArrowUpRight className="size-3" />
            </Link>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={onClose}
            aria-label="Close run console"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {!run ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <Terminal className="size-5 text-faint" />
          <p className="mt-2 text-[12px] text-ink">No run selected</p>
          <p className="mt-1 max-w-xs text-[10.5px] text-faint">
            Hit Run to queue the workflow and stream each node transition here.
          </p>
        </div>
      ) : tab === "activity" ? (
        <div className="flex min-h-0 flex-1">
          <div className="hidden w-[236px] shrink-0 overflow-y-auto border-r border-line p-2.5 sm:block">
            <p className="mono-label mb-1.5 px-1">steps</p>
            <div className="space-y-0.5">
              {nodes.map((node) => {
                const status = stepStatus(node);
                return (
                  <div
                    key={node.id}
                    className="flex items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-white/[0.02]"
                  >
                    <NodeIcon type={node.data.node.type} className="size-3 shrink-0 text-faint" />
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted">
                      {node.data.node.name}
                    </span>
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        status === "success" && "bg-success",
                        status === "failed" && "bg-danger",
                        status === "running" && "bg-lime pulse-dot",
                        status === "skipped" && "bg-faint/40",
                        status === "pending" && "bg-faint/25",
                      )}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div
            ref={logRef}
            className="min-w-0 flex-1 overflow-y-auto bg-[#07090a] p-3 font-mono text-[10px] leading-[1.8]"
          >
            {events.length > 0 ? (
              events.map((event) => (
                <div key={`${event.id}-${event.type}`} className="flex gap-2">
                  <span className="hidden shrink-0 text-faint/60 sm:block">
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
                          : "text-lime/70",
                    )}
                  >
                    {event.level === "error" ? "fail" : event.level === "warn" ? "warn" : "info"}
                  </span>
                  <span className="min-w-0 break-words text-muted">{event.message}</span>
                </div>
              ))
            ) : running || queued ? (
              <div className="flex items-center gap-2 text-faint">
                <Loader2 className="size-3 animate-spin" />
                {queued
                  ? "Waiting for a worker to claim this run…"
                  : "Waiting for the first event…"}
              </div>
            ) : (
              <p className="text-faint">No events were recorded for this run.</p>
            )}

            {queuedLong ? (
              <div className="mt-2 rounded border border-amber/20 bg-amber/[0.05] px-2.5 py-2 text-amber">
                Still queued. Is the worker running? Start it with{" "}
                <span className="text-ink">npm run dev:worker</span>.
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {run.error ? (
            <div className="mb-2 rounded-md border border-danger/20 bg-danger/[0.06] px-2.5 py-2 font-mono text-[10px] text-danger">
              {run.error}
            </div>
          ) : null}
          {run.output !== null && run.output !== undefined ? (
            <JsonView value={run.output} label="run output" maxHeight="max-h-40" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ChevronDown className="size-4 text-faint" />
              <p className="mt-1.5 text-[10.5px] text-faint">
                {running ? "Output appears when the run finishes." : "This run has no output."}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
