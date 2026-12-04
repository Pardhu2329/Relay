import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
let shuttingDown = false;

async function main() {
  const { claimQueuedRun } = await import("../lib/queue");
  const { processRun } = await import("../lib/runner");
  const { reapStuckRuns, tickScheduler } = await import("../lib/scheduler");

  const concurrency = Math.min(8, Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 2)));
  const pollIntervalMs = 800;
  const schedulerIntervalMs = 15_000;
  let schedulerBusy = false;

  async function workerLoop(id: number): Promise<void> {
    while (!shuttingDown) {
      try {
        const run = await claimQueuedRun();
        if (!run) {
          await sleep(pollIntervalMs);
          continue;
        }
        console.log(`[relay] worker ${id} claimed run ${run.id}`);
        await processRun(run.id);
      } catch (error) {
        console.error(`[relay] worker ${id} error:`, error);
        await sleep(1500);
      }
    }
  }

  async function schedulerLoop(): Promise<void> {
    while (!shuttingDown) {
      if (!schedulerBusy) {
        schedulerBusy = true;
        try {
          const fired = await tickScheduler();
          if (fired > 0) console.log(`[relay] scheduler queued ${fired} run(s)`);
        } catch (error) {
          console.error("[relay] scheduler error:", error);
        } finally {
          schedulerBusy = false;
        }
      }
      await sleep(schedulerIntervalMs);
    }
  }

  async function reaperLoop(): Promise<void> {
    while (!shuttingDown) {
      try {
        await reapStuckRuns();
      } catch (error) {
        console.error("[relay] reaper error:", error);
      }
      await sleep(60_000);
    }
  }

  console.log(`[relay] worker online · concurrency=${concurrency}`);
  console.log("[relay] queue=postgres (FOR UPDATE SKIP LOCKED) · scheduler=15s · reaper=60s");

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[relay] ${signal} received, finishing in-flight work…`);
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  const tasks = [
    ...Array.from({ length: concurrency }, (_, index) => workerLoop(index + 1)),
    schedulerLoop(),
    reaperLoop(),
  ];

  await Promise.all(tasks);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[relay] worker crashed:", error);
    process.exit(1);
  });
