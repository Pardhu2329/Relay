import { sql } from "drizzle-orm";
import { db } from "./db";
import { runs } from "./db/schema";
import { safeJson } from "./truncate";
import type { RunTrigger } from "./types";

export async function enqueueRun(options: {
  workflowId: string;
  trigger: RunTrigger;
  input?: unknown;
}): Promise<string> {
  const [row] = await db
    .insert(runs)
    .values({
      workflowId: options.workflowId,
      trigger: options.trigger,
      status: "queued",
      input: safeJson(options.input ?? {}),
    })
    .returning({ id: runs.id });

  if (!row) throw new Error("Could not enqueue the run.");
  return row.id;
}

export interface ClaimedRun {
  id: string;
  workflowId: string;
}

export async function claimQueuedRun(): Promise<ClaimedRun | null> {
  const result = await db.execute(sql`
    UPDATE runs
    SET status = 'running', started_at = now()
    WHERE id = (
      SELECT id
      FROM runs
      WHERE status = 'queued'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, workflow_id
  `);

  const rows = result as unknown as Array<{ id: string; workflow_id: string }>;
  const row = rows[0];
  return row ? { id: row.id, workflowId: row.workflow_id } : null;
}
