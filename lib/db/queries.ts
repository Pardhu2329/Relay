import { and, asc, desc, eq, gt, gte, inArray, type SQL, sql } from "drizzle-orm";
import type {
  NodeRunStatus,
  RunDetail,
  RunStatus,
  RunSummary,
  RunTrigger,
  WorkflowWithMeta,
} from "../types";
import { db } from "./index";
import { credentials, nodeRuns, runEvents, runs, workflows } from "./schema";

interface RunAggregate {
  workflowId: string;
  count: number;
  success: number;
  lastRunAt: Date | null;
}

export async function getWorkflowsForUser(userId: string): Promise<WorkflowWithMeta[]> {
  const workflowRows = await db
    .select()
    .from(workflows)
    .where(eq(workflows.userId, userId))
    .orderBy(desc(workflows.updatedAt));

  if (workflowRows.length === 0) return [];

  const ids = workflowRows.map((workflow) => workflow.id);
  const stats = (await db
    .select({
      workflowId: runs.workflowId,
      count: sql<number>`count(*)::int`,
      success: sql<number>`count(*) filter (where ${runs.status} = 'success')::int`,
      lastRunAt: sql<Date | null>`max(${runs.createdAt})`,
    })
    .from(runs)
    .where(inArray(runs.workflowId, ids))
    .groupBy(runs.workflowId)) as RunAggregate[];

  const statsById = new Map(stats.map((stat) => [stat.workflowId, stat]));

  return workflowRows.map((workflow) => {
    const stat = statsById.get(workflow.id);
    const count = stat?.count ?? 0;
    return {
      ...workflow,
      runCount: count,
      successRate: count > 0 ? ((stat?.success ?? 0) / count) * 100 : null,
      lastRunAt: stat?.lastRunAt ? new Date(stat.lastRunAt) : workflow.lastRunAt,
    };
  });
}

export async function getWorkflowForUser(workflowId: string, userId: string) {
  const rows = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.id, workflowId), eq(workflows.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

function toRunSummary(row: {
  id: string;
  workflowId: string;
  workflowName: string;
  status: RunStatus;
  trigger: RunTrigger;
  durationMs: number | null;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}): RunSummary {
  return row;
}

export async function listRecentRuns(userId: string, limit = 6): Promise<RunSummary[]> {
  const rows = await db
    .select({
      id: runs.id,
      workflowId: runs.workflowId,
      workflowName: workflows.name,
      status: runs.status,
      trigger: runs.trigger,
      durationMs: runs.durationMs,
      error: runs.error,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(eq(workflows.userId, userId))
    .orderBy(desc(runs.createdAt))
    .limit(limit);
  return rows.map(toRunSummary);
}

export interface DashboardData {
  stats: {
    totalRuns: number;
    successRate: number | null;
    avgDurationMs: number | null;
    activeWorkflows: number;
    failedRuns: number;
  };
  chart: Array<{ date: string; label: string; success: number; failed: number }>;
  workflows: WorkflowWithMeta[];
  recentRuns: RunSummary[];
}

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const workflowRows = await getWorkflowsForUser(userId);
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const runRows = await db
    .select({
      status: runs.status,
      durationMs: runs.durationMs,
      createdAt: runs.createdAt,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(and(eq(workflows.userId, userId), gte(runs.createdAt, since)))
    .orderBy(desc(runs.createdAt));

  const completed = runRows.filter((run) => run.status === "success" || run.status === "failed");
  const successes = completed.filter((run) => run.status === "success").length;
  const durations = completed.map((run) => run.durationMs ?? 0).filter((duration) => duration > 0);

  const chart: DashboardData["chart"] = [];
  const today = new Date();
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset),
    );
    const key = date.toISOString().slice(0, 10);
    chart.push({
      date: key,
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      success: 0,
      failed: 0,
    });
  }
  const byDate = new Map(chart.map((entry) => [entry.date, entry]));
  for (const run of runRows) {
    const key = run.createdAt.toISOString().slice(0, 10);
    const entry = byDate.get(key);
    if (!entry) continue;
    if (run.status === "success") entry.success += 1;
    if (run.status === "failed") entry.failed += 1;
  }

  const recentRuns = await listRecentRuns(userId, 6);

  return {
    stats: {
      totalRuns: runRows.length,
      successRate: completed.length > 0 ? (successes / completed.length) * 100 : null,
      avgDurationMs:
        durations.length > 0
          ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length)
          : null,
      activeWorkflows: workflowRows.filter((workflow) => workflow.status === "active").length,
      failedRuns: completed.length - successes,
    },
    chart,
    workflows: workflowRows,
    recentRuns,
  };
}

export interface RunFilters {
  status?: RunStatus;
  trigger?: RunTrigger;
  workflowId?: string;
  limit?: number;
  offset?: number;
}

export async function listRunsForUser(
  userId: string,
  filters: RunFilters = {},
): Promise<{ runs: RunSummary[]; total: number }> {
  const conditions: SQL[] = [eq(workflows.userId, userId)];
  if (filters.status) conditions.push(eq(runs.status, filters.status));
  if (filters.trigger) conditions.push(eq(runs.trigger, filters.trigger));
  if (filters.workflowId) conditions.push(eq(runs.workflowId, filters.workflowId));

  const where = and(...conditions);
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  const offset = Math.max(0, filters.offset ?? 0);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(where);

  const rows = await db
    .select({
      id: runs.id,
      workflowId: runs.workflowId,
      workflowName: workflows.name,
      status: runs.status,
      trigger: runs.trigger,
      durationMs: runs.durationMs,
      error: runs.error,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(where)
    .orderBy(desc(runs.createdAt))
    .limit(limit)
    .offset(offset);

  return { runs: rows.map(toRunSummary), total: countRow?.total ?? 0 };
}

export async function getRunDetail(runId: string, userId: string): Promise<RunDetail | null> {
  const rows = await db
    .select({
      id: runs.id,
      workflowId: runs.workflowId,
      workflowName: workflows.name,
      status: runs.status,
      trigger: runs.trigger,
      input: runs.input,
      output: runs.output,
      error: runs.error,
      durationMs: runs.durationMs,
      createdAt: runs.createdAt,
      startedAt: runs.startedAt,
      finishedAt: runs.finishedAt,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(and(eq(runs.id, runId), eq(workflows.userId, userId)))
    .limit(1);

  const run = rows[0];
  if (!run) return null;

  const nodeRunRows = await db
    .select()
    .from(nodeRuns)
    .where(eq(nodeRuns.runId, runId))
    .orderBy(asc(nodeRuns.startedAt));

  const eventRows = await db
    .select()
    .from(runEvents)
    .where(eq(runEvents.runId, runId))
    .orderBy(asc(runEvents.id));

  return {
    run,
    nodeRuns: nodeRunRows.map((node) => ({
      ...node,
      status: node.status as NodeRunStatus,
    })),
    events: eventRows,
  };
}

export async function getLatestRunForWorkflow(workflowId: string) {
  const rows = await db
    .select()
    .from(runs)
    .where(eq(runs.workflowId, workflowId))
    .orderBy(desc(runs.createdAt))
    .limit(1);

  const run = rows[0];
  if (!run) return null;

  const nodeRunRows = await db
    .select()
    .from(nodeRuns)
    .where(eq(nodeRuns.runId, run.id))
    .orderBy(asc(nodeRuns.startedAt));

  const eventRows = await db
    .select()
    .from(runEvents)
    .where(eq(runEvents.runId, run.id))
    .orderBy(desc(runEvents.id))
    .limit(80);

  return {
    run,
    nodeRuns: nodeRunRows,
    events: eventRows.reverse(),
  };
}

export async function getRunEventsAfter(runId: string, afterId: number) {
  return db
    .select()
    .from(runEvents)
    .where(and(eq(runEvents.runId, runId), gt(runEvents.id, afterId)))
    .orderBy(asc(runEvents.id))
    .limit(200);
}

export async function getRunControl(runId: string, userId: string) {
  const rows = await db
    .select({ status: runs.status, updatedAt: runs.finishedAt })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(and(eq(runs.id, runId), eq(workflows.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getWorkflowsForPicker(userId: string) {
  return db
    .select({ id: workflows.id, name: workflows.name })
    .from(workflows)
    .where(eq(workflows.userId, userId))
    .orderBy(asc(workflows.name));
}

export async function getCredentialsForUser(userId: string) {
  return db
    .select({
      id: credentials.id,
      name: credentials.name,
      type: credentials.type,
      createdAt: credentials.createdAt,
    })
    .from(credentials)
    .where(eq(credentials.userId, userId))
    .orderBy(desc(credentials.createdAt));
}

export async function getCredentialOptions(userId: string) {
  return db
    .select({ id: credentials.id, name: credentials.name, type: credentials.type })
    .from(credentials)
    .where(eq(credentials.userId, userId))
    .orderBy(asc(credentials.name));
}
