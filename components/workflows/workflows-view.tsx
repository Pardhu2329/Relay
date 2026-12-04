"use client";

import {
  Boxes,
  ChevronDown,
  Clock3,
  MoreHorizontal,
  Pause,
  Play,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Workflow as WorkflowIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { NodeIcon } from "@/components/node-icon";
import { PageHeader } from "@/components/page-header";
import { WorkflowStatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { isTriggerType, nodeDefinition } from "@/lib/nodes";
import type { WorkflowWithMeta } from "@/lib/types";
import { cn, formatPercent, formatRelative } from "@/lib/utils";
import { NewWorkflowDialog } from "./new-workflow-dialog";

type Filter = "all" | "active" | "paused" | "draft";

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "draft", label: "Drafts" },
];

function WorkflowCard({ workflow }: { workflow: WorkflowWithMeta }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<"run" | "toggle" | "delete" | null>(null);

  const trigger = workflow.graph.nodes.find((node) => isTriggerType(node.type));
  const definition = trigger ? nodeDefinition(trigger.type) : null;
  const active = workflow.status === "active";

  async function runWorkflow() {
    setMenuOpen(false);
    setBusy("run");
    try {
      const response = await fetch(`/api/workflows/${workflow.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: {} }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not start the run.");
      toast.success("Run queued", {
        description: "Opening the live execution trail…",
      });
      router.push(`/runs/${payload.runId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not run the workflow.");
      setBusy(null);
    }
  }

  async function toggleStatus() {
    setMenuOpen(false);
    setBusy("toggle");
    try {
      const response = await fetch(`/api/workflows/${workflow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: active ? "paused" : "active" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not update the workflow.");
      toast.success(active ? "Workflow paused" : "Workflow activated");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the workflow.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteWorkflow() {
    setBusy("delete");
    try {
      const response = await fetch(`/api/workflows/${workflow.id}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not delete the workflow.");
      toast.success("Workflow deleted");
      setDeleteOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the workflow.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-panel transition-all duration-200 hover:border-line-strong hover:shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)]">
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-lg border"
          style={{
            color: definition?.color ?? "#c9f26b",
            borderColor: `${definition?.color ?? "#c9f26b"}26`,
            background: `${definition?.color ?? "#c9f26b"}10`,
          }}
        >
          {trigger ? (
            <NodeIcon type={trigger.type} className="size-4" />
          ) : (
            <WorkflowIcon className="size-4" />
          )}
        </span>
        <div className="flex items-center gap-1.5">
          <WorkflowStatusBadge status={workflow.status} />
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-faint"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Workflow actions"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal className="size-4" />
            </Button>
            {menuOpen ? (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  tabIndex={-1}
                />
                <div className="absolute right-0 top-8 z-20 w-44 overflow-hidden rounded-lg border border-line bg-overlay py-1 shadow-2xl animate-fade">
                  <button
                    type="button"
                    onClick={toggleStatus}
                    disabled={busy !== null}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11.5px] text-muted hover:bg-white/5 hover:text-ink disabled:opacity-50"
                  >
                    {active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    {active ? "Pause workflow" : "Activate workflow"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setDeleteOpen(true);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11.5px] text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="px-4">
        <Link
          href={`/workflows/${workflow.id}`}
          className="text-[14px] font-medium tracking-[-0.01em] text-ink transition-colors hover:text-lime"
        >
          {workflow.name}
        </Link>
        <p className="mt-1.5 line-clamp-2 min-h-[34px] text-[12px] leading-relaxed text-muted">
          {workflow.description || "No description yet."}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5 px-4">
        {trigger ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-muted">
            <NodeIcon type={trigger.type} className="size-2.5" />
            {definition?.label}
          </span>
        ) : (
          <span className="font-mono text-[9px] text-faint">No trigger</span>
        )}
        <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
          <Boxes className="size-2.5" />
          {workflow.graph.nodes.length} nodes
        </span>
        {workflow.runCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
            <Clock3 className="size-2.5" />
            {formatRelative(workflow.lastRunAt)}
          </span>
        ) : null}
      </div>

      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-line px-4 py-3">
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">runs</p>
          <p className="mt-0.5 text-[12px] font-medium text-ink">{workflow.runCount}</p>
        </div>
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">success</p>
          <p
            className={cn(
              "mt-0.5 text-[12px] font-medium",
              workflow.successRate === null
                ? "text-faint"
                : workflow.successRate >= 90
                  ? "text-lime"
                  : "text-amber",
            )}
          >
            {formatPercent(workflow.successRate)}
          </p>
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[10.5px]"
            onClick={runWorkflow}
            disabled={busy !== null}
          >
            <PlayCircle className="size-3.5" />
            {busy === "run" ? "Queuing" : "Run"}
          </Button>
          <Link
            href={`/workflows/${workflow.id}`}
            className={buttonVariants({
              variant: "secondary",
              size: "sm",
              className: "h-7 px-2 text-[10.5px]",
            })}
          >
            Open
            <ChevronDown className="size-3 -rotate-90" />
          </Link>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this workflow?"
        description={`“${workflow.name}” and its full run history will be removed. This cannot be undone.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={deleteWorkflow} disabled={busy === "delete"}>
              <Trash2 className="size-3.5" />
              {busy === "delete" ? "Deleting…" : "Delete workflow"}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-muted">
          Runs, node-level payloads, and scheduled executions tied to this workflow are deleted with
          it. Any external service calling its webhook will receive a 404.
        </p>
      </Modal>
    </div>
  );
}

export function WorkflowsView({
  workflows,
  initialNew = false,
}: {
  workflows: WorkflowWithMeta[];
  initialNew?: boolean;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(initialNew);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (initialNew) {
      router.replace("/workflows", { scroll: false });
    }
  }, [initialNew, router]);

  const filtered = workflows.filter((workflow) => {
    const matchesSearch =
      !search ||
      workflow.name.toLowerCase().includes(search.toLowerCase()) ||
      workflow.description.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "all" || workflow.status === filter;
    return matchesSearch && matchesFilter;
  });

  const activeCount = workflows.filter((workflow) => workflow.status === "active").length;
  const totalRuns = workflows.reduce((sum, workflow) => sum + workflow.runCount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workflows"
        title="Your automation library"
        description="Compose, activate, and inspect every flow. A draft can be run by hand but never fires on its own."
        actions={
          <Button variant="primary" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" /> New workflow
          </Button>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-panel/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-muted" />
            <strong className="font-medium text-ink">{workflows.length}</strong> workflows
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-lime" />
            <strong className="font-medium text-ink">{activeCount}</strong> active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-sky" />
            <strong className="font-medium text-ink">{totalRuns}</strong> total runs
          </span>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search workflows…"
              className="h-8 w-full pl-8 text-[11.5px] sm:w-52"
            />
          </div>
          <div className="flex rounded-lg border border-line bg-black/20 p-0.5">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.08em] transition-colors",
                  filter === item.id ? "bg-white/[0.08] text-ink" : "text-faint hover:text-muted",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((workflow) => (
            <WorkflowCard key={workflow.id} workflow={workflow} />
          ))}
        </div>
      ) : workflows.length === 0 ? (
        <EmptyState
          icon={<WorkflowIcon className="size-5" />}
          title="No workflows yet"
          description="Start from a template with webhooks, cron schedules, branches, or AI steps. Everything is editable."
          action={
            <Button variant="primary" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" /> Create your first workflow
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={<Search className="size-5" />}
          title="No workflows match"
          description="Try a different search term or status filter."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}

      <NewWorkflowDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
