import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RunSummary } from "@/lib/types";
import { formatDuration, formatRelative } from "@/lib/utils";
import { RunStatusBadge, TriggerBadge } from "./status-badge";

export function RunRows({ runs }: { runs: RunSummary[] }) {
  return (
    <div>
      <div className="hidden grid-cols-[112px_1fr_92px_80px_105px_16px] items-center gap-3 border-b border-line px-4 py-2.5 lg:grid">
        <span className="mono-label">status</span>
        <span className="mono-label">workflow</span>
        <span className="mono-label">trigger</span>
        <span className="mono-label">duration</span>
        <span className="mono-label text-right">when</span>
        <span />
      </div>
      <div>
        {runs.map((run) => (
          <Link
            key={run.id}
            href={`/runs/${run.id}`}
            className="group grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line/70 px-4 py-3.5 transition-colors last:border-b-0 hover:bg-white/[0.025] lg:grid-cols-[112px_1fr_92px_80px_105px_16px]"
          >
            <div className="flex items-center gap-3 lg:contents">
              <RunStatusBadge status={run.status} />
              <div className="min-w-0 lg:contents">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-medium text-ink transition-colors group-hover:text-lime">
                    {run.workflowName}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[9px] text-faint">
                    run {run.id.slice(0, 8)}
                    {run.error ? ` · ${run.error.slice(0, 44)}` : ""}
                  </p>
                </div>
              </div>
            </div>
            <div className="hidden lg:block">
              <TriggerBadge trigger={run.trigger} />
            </div>
            <span className="hidden font-mono text-[10.5px] text-muted lg:block">
              {formatDuration(run.durationMs)}
            </span>
            <div className="flex items-center justify-end gap-2 lg:contents">
              <span className="whitespace-nowrap text-right font-mono text-[9.5px] text-faint">
                {formatRelative(run.createdAt)}
              </span>
              <ChevronRight className="hidden size-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-muted lg:block" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
