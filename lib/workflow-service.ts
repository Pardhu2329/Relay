import { and, eq, ne } from "drizzle-orm";
import { nextCronDate } from "./cron";
import { db } from "./db";
import { schedules, workflows } from "./db/schema";
import { makeWebhookToken } from "./nodes";
import type { WorkflowGraph, WorkflowStatus } from "./types";

export function ensureWebhookToken(graph: WorkflowGraph): {
  graph: WorkflowGraph;
  webhookToken: string | null;
  changed: boolean;
} {
  const trigger = graph.nodes.find((node) => node.type === "webhookTrigger");
  if (!trigger) return { graph, webhookToken: null, changed: false };

  const token = String(trigger.config.token ?? "").trim();
  if (token) return { graph, webhookToken: token, changed: false };

  const nextToken = makeWebhookToken();
  return {
    graph: {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.id === trigger.id ? { ...node, config: { ...node.config, token: nextToken } } : node,
      ),
    },
    webhookToken: nextToken,
    changed: true,
  };
}

export async function assertWebhookTokenAvailable(
  token: string | null,
  workflowId?: string,
): Promise<boolean> {
  if (!token) return true;
  const conditions = workflowId
    ? and(eq(workflows.webhookToken, token), ne(workflows.id, workflowId))
    : eq(workflows.webhookToken, token);
  const rows = await db.select({ id: workflows.id }).from(workflows).where(conditions).limit(1);
  return rows.length === 0;
}

export async function syncWorkflowSchedule(
  workflowId: string,
  graph: WorkflowGraph,
  status: WorkflowStatus,
): Promise<void> {
  const trigger = graph.nodes.find((node) => node.type === "scheduleTrigger");
  if (!trigger) {
    await db.delete(schedules).where(eq(schedules.workflowId, workflowId));
    return;
  }

  const cron = String(trigger.config.cron ?? "").trim();
  const timezone = String(trigger.config.timezone ?? "UTC");
  const next = nextCronDate(cron, timezone);
  const now = new Date();
  const enabled = status === "active" && next !== null;

  const existing = await db
    .select()
    .from(schedules)
    .where(eq(schedules.workflowId, workflowId))
    .limit(1);

  if (existing[0]) {
    const shouldRefreshNext = !existing[0].nextRunAt || existing[0].nextRunAt <= now;
    await db
      .update(schedules)
      .set({
        cron,
        timezone,
        enabled,
        nextRunAt: shouldRefreshNext && next ? next : existing[0].nextRunAt,
        updatedAt: now,
      })
      .where(eq(schedules.workflowId, workflowId));
    return;
  }

  await db.insert(schedules).values({
    workflowId,
    cron,
    timezone,
    nextRunAt: next ?? new Date(now.getTime() + 60 * 60 * 1000),
    enabled,
  });
}
