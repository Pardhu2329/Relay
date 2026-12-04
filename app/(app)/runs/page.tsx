import { Filter, History, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { RunRows } from "@/components/run-rows";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { getSession } from "@/lib/auth";
import { getWorkflowsForPicker, listRunsForUser } from "@/lib/db/queries";
import type { RunStatus, RunTrigger } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Runs",
};

export const dynamic = "force-dynamic";

const pageSize = 20;

const statusOptions = ["", "queued", "running", "success", "failed"] as const;
const triggerOptions = ["", "manual", "webhook", "schedule", "retry"] as const;

function parseStatus(value: string | undefined): RunStatus | undefined {
  return value && (statusOptions as readonly string[]).includes(value)
    ? (value as RunStatus)
    : undefined;
}

function parseTrigger(value: string | undefined): RunTrigger | undefined {
  return value && (triggerOptions as readonly string[]).includes(value)
    ? (value as RunTrigger)
    : undefined;
}

function withParams(
  current: Record<string, string | undefined>,
  changes: Record<string, string | undefined>,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...changes })) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/runs?${query}` : "/runs";
}

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    trigger?: string;
    workflow?: string;
    page?: string;
  }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const params = await searchParams;
  const status = parseStatus(params.status);
  const trigger = parseTrigger(params.trigger);
  const workflowId = params.workflow || undefined;
  const page = Math.max(1, Number(params.page ?? "1") || 1);
  const offset = (page - 1) * pageSize;

  const [{ runs, total }, workflows] = await Promise.all([
    listRunsForUser(user.id, {
      status,
      trigger,
      workflowId,
      limit: pageSize,
      offset,
    }),
    getWorkflowsForPicker(user.id),
  ]);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const showingFrom = total === 0 ? 0 : offset + 1;
  const showingTo = Math.min(offset + runs.length, total);
  const currentQuery = {
    status: params.status,
    trigger: params.trigger,
    workflow: params.workflow,
  };
  const hasFilters = Boolean(params.status || params.trigger || params.workflow);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Execution history"
        title="Every run leaves a trail"
        description="Filter by workflow, trigger, or status. Each row opens the node-level timeline, payloads, and event log."
        actions={
          <Link href="/workflows" className={buttonVariants({ variant: "secondary" })}>
            Open workflows
          </Link>
        }
      />

      <form
        method="GET"
        action="/runs"
        className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-end"
      >
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="mono-label mb-1.5 block" htmlFor="status">
              Status
            </label>
            <Select id="status" name="status" defaultValue={params.status ?? ""} className="h-9">
              <option value="">All statuses</option>
              <option value="success">Succeeded</option>
              <option value="failed">Failed</option>
              <option value="running">Running</option>
              <option value="queued">Queued</option>
            </Select>
          </div>
          <div>
            <label className="mono-label mb-1.5 block" htmlFor="trigger">
              Trigger
            </label>
            <Select id="trigger" name="trigger" defaultValue={params.trigger ?? ""} className="h-9">
              <option value="">All triggers</option>
              <option value="manual">Manual</option>
              <option value="webhook">Webhook</option>
              <option value="schedule">Schedule</option>
              <option value="retry">Retry</option>
            </Select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="mono-label mb-1.5 block" htmlFor="workflow">
              Workflow
            </label>
            <Select
              id="workflow"
              name="workflow"
              defaultValue={params.workflow ?? ""}
              className="h-9"
            >
              <option value="">All workflows</option>
              {workflows.map((workflow) => (
                <option key={workflow.id} value={workflow.id}>
                  {workflow.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className={cn(buttonVariants({ variant: "primary", size: "md" }), "h-9")}
          >
            <Filter className="size-3.5" /> Apply
          </button>
          {hasFilters ? (
            <Link
              href="/runs"
              className={buttonVariants({ variant: "ghost", size: "md", className: "h-9" })}
            >
              <RotateCcw className="size-3.5" /> Reset
            </Link>
          ) : null}
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-[12.5px] font-medium text-ink">
            {total} run{total === 1 ? "" : "s"}
          </p>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
            {showingFrom}–{showingTo} of {total}
          </p>
        </div>
        {runs.length > 0 ? (
          <RunRows runs={runs} />
        ) : (
          <EmptyState
            icon={<History className="size-5" />}
            title={hasFilters ? "No runs match those filters" : "No runs yet"}
            description={
              hasFilters
                ? "Reset the filters to see the full execution history."
                : "Run a workflow manually, hit a webhook, or wait for a schedule. Every execution will land here."
            }
            action={
              hasFilters ? (
                <Link href="/runs" className={buttonVariants({ variant: "secondary" })}>
                  Clear filters
                </Link>
              ) : (
                <Link href="/workflows" className={buttonVariants({ variant: "primary" })}>
                  Open workflows
                </Link>
              )
            }
            className="border-0"
          />
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-between border-t border-line px-4 py-3">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 ? (
                <Link
                  href={withParams(currentQuery, { page: String(page - 1) })}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link
                  href={withParams(currentQuery, { page: String(page + 1) })}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Next
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
