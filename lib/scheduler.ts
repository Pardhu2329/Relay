import { sql } from "drizzle-orm";
import { nextCronDate } from "./cron";
import { db } from "./db";
import { runs, schedules } from "./db/schema";
import { safeJson } from "./truncate";

interface DueSchedule {
  id: string;
  workflow_id: string;
  cron: string;
  timezone: string;
  name: string;
}

export async function tickScheduler(): Promise<number> {
  let fired = 0;
  const now = new Date();

  await db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      SELECT s.id, s.workflow_id, s.cron, s.timezone, w.name
      FROM schedules s
      INNER JOIN workflows w ON w.id = s.workflow_id
      WHERE s.enabled = true
        AND s.next_run_at <= now()
        AND w.status = 'active'
      ORDER BY s.next_run_at ASC
      LIMIT 25
      FOR UPDATE OF s SKIP LOCKED
    `);
    const due = result as unknown as DueSchedule[];

    for (const schedule of due) {
      const next = nextCronDate(schedule.cron, schedule.timezone, now);
      await tx
        .update(schedules)
        .set({
          nextRunAt: next ?? now,
          enabled: next !== null,
          updatedAt: now,
        })
        .where(sql`${schedules.id} = ${schedule.id}`);

      if (!next) {
        console.warn(
          `[relay] disabled schedule ${schedule.id}: invalid cron “${schedule.cron}” (${schedule.timezone})`,
        );
        continue;
      }

      await tx.insert(runs).values({
        workflowId: schedule.workflow_id,
        trigger: "schedule",
        status: "queued",
        input: safeJson({
          scheduledAt: now.toISOString(),
          cron: schedule.cron,
          timezone: schedule.timezone,
          workflow: { id: schedule.workflow_id, name: schedule.name },
        }),
      });
      fired += 1;
    }
  });

  return fired;
}

export async function reapStuckRuns(): Promise<void> {
  await db.execute(sql`
    UPDATE runs
    SET status = 'failed',
        error = COALESCE(error, 'Run timed out: the worker did not finish within 15 minutes.'),
        finished_at = now(),
        duration_ms = COALESCE(duration_ms, 900000)
    WHERE status = 'running'
      AND started_at < now() - interval '15 minutes'
  `);
}
