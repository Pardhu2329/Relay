import { and, eq, inArray } from "drizzle-orm";
import { generateAi } from "./ai";
import { loadCredential } from "./credentials";
import { db } from "./db";
import { nodeRuns, runEvents, runs, workflows } from "./db/schema";
import type { ExecuteServices } from "./engine/contracts";
import { executeGraph } from "./engine/execute";
import { evaluateExpression, runCode } from "./engine/sandbox";
import { requestHttp } from "./http";
import { errorMessage, safeJson } from "./truncate";
import type { NodeRunStatus, RunStatus } from "./types";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function addEvent(
  runId: string,
  level: "info" | "warn" | "error",
  type: string,
  message: string,
  data?: unknown,
): Promise<void> {
  await db.insert(runEvents).values({
    runId,
    level,
    type,
    message,
    data: data === undefined ? null : safeJson(data, { maxString: 2000 }),
  });
}

function services(userId: string): ExecuteServices {
  return {
    requestHttp,
    generateAi,
    loadCredential: (credentialId) => loadCredential(credentialId, userId),
    sleep,
    runCode,
    evaluateExpression,
    now: () => new Date(),
  };
}

export async function processRun(runId: string): Promise<void> {
  const rows = await db
    .select({
      run: runs,
      workflow: workflows,
    })
    .from(runs)
    .innerJoin(workflows, eq(runs.workflowId, workflows.id))
    .where(eq(runs.id, runId))
    .limit(1);

  const row = rows[0];
  if (!row) return;
  const { run, workflow } = row;
  if (run.status !== "running") return;

  const startedAt = run.startedAt ?? new Date();
  const startedMs = startedAt.getTime();

  await db
    .insert(nodeRuns)
    .values(
      workflow.graph.nodes.map((node) => ({
        runId: run.id,
        nodeId: node.id,
        nodeType: node.type,
        nodeName: node.name,
        status: "pending" as NodeRunStatus,
      })),
    )
    .onConflictDoNothing();

  await addEvent(run.id, "info", "run.started", `Run started for “${workflow.name}”`, {
    trigger: run.trigger,
  });

  try {
    const result = await executeGraph({
      graph: workflow.graph,
      trigger: run.trigger,
      triggerInput: run.input,
      runId: run.id,
      userId: workflow.userId,
      services: services(workflow.userId),
      callbacks: {
        onNodeStart: async (node, input, attempt) => {
          await db
            .update(nodeRuns)
            .set({
              status: "running",
              attempt,
              input: safeJson(input),
              startedAt: new Date(),
              error: null,
            })
            .where(and(eq(nodeRuns.runId, run.id), eq(nodeRuns.nodeId, node.id)));
        },
        onNodeFinish: async (payload) => {
          if (payload.status === "skipped") {
            await db
              .update(nodeRuns)
              .set({
                status: "skipped",
                error: payload.error ?? null,
                durationMs: 0,
              })
              .where(and(eq(nodeRuns.runId, run.id), eq(nodeRuns.nodeId, payload.node.id)));
            return;
          }

          const now = new Date();
          await db
            .update(nodeRuns)
            .set({
              status: payload.status,
              attempt: payload.attempt,
              input: safeJson(payload.input),
              output: safeJson(payload.display ?? payload.output),
              error: payload.error ?? null,
              finishedAt: now,
              durationMs: payload.durationMs,
            })
            .where(and(eq(nodeRuns.runId, run.id), eq(nodeRuns.nodeId, payload.node.id)));
        },
        onLog: async (event) => {
          await addEvent(run.id, event.level, event.type, event.message, event.data);
        },
      },
    });

    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedMs);
    await addEvent(run.id, "info", "run.succeeded", `Run completed in ${durationMs}ms`, {
      durationMs,
    });
    await db
      .update(runs)
      .set({
        status: "success",
        output: safeJson(result.output),
        error: null,
        finishedAt,
        durationMs,
      })
      .where(eq(runs.id, run.id));
    await db.update(workflows).set({ lastRunAt: finishedAt }).where(eq(workflows.id, workflow.id));

    console.info(`[relay] run ${run.id} succeeded in ${durationMs}ms`);
  } catch (error) {
    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedMs);
    const message = errorMessage(error);

    await addEvent(run.id, "error", "run.failed", message, {
      durationMs,
    });

    await db
      .update(runs)
      .set({
        status: "failed",
        error: message,
        finishedAt,
        durationMs,
      })
      .where(eq(runs.id, run.id));

    await db
      .update(nodeRuns)
      .set({ status: "skipped", error: "Skipped because an earlier step failed." })
      .where(
        and(
          eq(nodeRuns.runId, run.id),
          inArray(nodeRuns.status, ["pending", "running"] as NodeRunStatus[]),
        ),
      );

    await db.update(workflows).set({ lastRunAt: finishedAt }).where(eq(workflows.id, workflow.id));

    console.error(`[relay] run ${run.id} failed: ${message}`);
  }
}

export async function getRunStatusForSse(runId: string): Promise<RunStatus | null> {
  const rows = await db
    .select({ status: runs.status })
    .from(runs)
    .where(eq(runs.id, runId))
    .limit(1);
  return rows[0]?.status ?? null;
}
