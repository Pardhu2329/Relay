import { cn, formatPercent } from "@/lib/utils";

export function RunMix({
  success,
  failed,
  running,
  activeWorkflows,
}: {
  success: number;
  failed: number;
  running: number;
  activeWorkflows: number;
}) {
  const total = success + failed;
  const rate = total > 0 ? Math.round((success / total) * 100) : 0;
  const circumferenceRate = Math.min(100, Math.max(0, rate));

  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[13px] font-medium text-ink">Run mix</p>
          <p className="mt-0.5 text-[11.5px] text-faint">Completed runs · 14 days</p>
        </div>
        <span className="rounded-md border border-line bg-black/20 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
          14d
        </span>
      </div>

      <div className="mt-6 flex items-center gap-6">
        <div
          className="relative grid size-[118px] shrink-0 place-items-center rounded-full"
          style={{
            background: `conic-gradient(${rate > 0 ? "#c9f26b" : "#2a3034"} ${circumferenceRate * 3.6}deg, #242a2e 0deg)`,
          }}
        >
          <div className="grid size-[92px] place-items-center rounded-full border border-line/60 bg-panel text-center">
            <div>
              <p className="text-[22px] font-semibold tracking-[-0.04em] text-ink">
                {total > 0 ? `${rate}%` : "—"}
              </p>
              <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">success</p>
            </div>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-lime" /> Succeeded
            </span>
            <span className="font-mono text-ink">{success}</span>
          </div>
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-danger/80" /> Failed
            </span>
            <span className="font-mono text-ink">{failed}</span>
          </div>
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2 rounded-full bg-sky/80" /> In flight
            </span>
            <span className="font-mono text-ink">{running}</span>
          </div>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-4">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">active flows</p>
          <p className="mt-1 text-[15px] font-medium text-ink">{activeWorkflows}</p>
        </div>
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">reliability</p>
          <p
            className={cn("mt-1 text-[15px] font-medium", rate >= 90 ? "text-lime" : "text-amber")}
          >
            {total > 0 ? formatPercent(rate) : "No data"}
          </p>
        </div>
      </div>
    </div>
  );
}
