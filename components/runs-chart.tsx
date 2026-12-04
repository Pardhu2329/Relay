import { cn } from "@/lib/utils";

interface ChartPoint {
  date: string;
  label: string;
  success: number;
  failed: number;
}

export function RunsChart({ data }: { data: ChartPoint[] }) {
  const max = Math.max(1, ...data.map((point) => point.success + point.failed));
  const totalSuccess = data.reduce((sum, point) => sum + point.success, 0);
  const totalFailed = data.reduce((sum, point) => sum + point.failed, 0);

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-ink">Run volume</p>
          <p className="mt-0.5 text-[11.5px] text-faint">Last 14 days</p>
        </div>
        <div className="flex items-center gap-4 text-[10.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-lime" /> {totalSuccess} ok
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-danger/80" /> {totalFailed} failed
          </span>
        </div>
      </div>

      <div className="relative mt-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40">
          {[0, 1, 2, 3].map((line) => (
            <div
              key={line}
              className="absolute inset-x-0 border-t border-dashed border-white/[0.045]"
              style={{ top: `${(line / 3) * 100}%` }}
            />
          ))}
        </div>
        <div className="relative flex h-40 items-end gap-[5px] sm:gap-2">
          {data.map((point, index) => {
            const total = point.success + point.failed;
            const successHeight = total === 0 ? 0 : (point.success / max) * 160;
            const failedHeight = total === 0 ? 0 : (point.failed / max) * 160;
            const isToday = index === data.length - 1;
            return (
              <div
                key={point.date}
                className="group relative flex h-full flex-1 flex-col items-center justify-end"
                title={`${point.label}: ${point.success} succeeded, ${point.failed} failed`}
              >
                <div className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-overlay px-2 py-1 text-[10px] text-ink shadow-xl group-hover:block">
                  {point.label} · {point.success} ok · {point.failed} failed
                </div>
                {total === 0 ? (
                  <div className="h-[2px] w-full max-w-4 rounded-full bg-white/[0.055]" />
                ) : (
                  <div className="flex w-full max-w-4 flex-col-reverse">
                    <div
                      className={cn(
                        "w-full rounded-t-[3px] bg-gradient-to-t from-lime/45 to-lime transition-opacity",
                        isToday ? "opacity-100" : "opacity-80 group-hover:opacity-100",
                      )}
                      style={{ height: Math.max(successHeight, point.success > 0 ? 3 : 0) }}
                    />
                    <div
                      className="w-full rounded-t-[3px] bg-danger/60"
                      style={{ height: Math.max(failedHeight, point.failed > 0 ? 3 : 0) }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-2.5 flex gap-[5px] sm:gap-2">
          {data.map((point, index) => (
            <div key={point.date} className="flex-1 text-center">
              <span
                className={cn(
                  "font-mono text-[8.5px] uppercase tracking-wide text-faint",
                  index % 2 !== 0 && "opacity-0 sm:opacity-100",
                )}
              >
                {point.label.split(" ")[1]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
