import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = "lime",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  accent?: "lime" | "violet" | "sky" | "amber";
  className?: string;
}) {
  const accents = {
    lime: "bg-lime/10 text-lime border-lime/15",
    violet: "bg-violet/10 text-violet border-violet/15",
    sky: "bg-sky/10 text-sky border-sky/15",
    amber: "bg-amber/10 text-amber border-amber/15",
  };

  return (
    <div className={cn("card relative overflow-hidden p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-muted">{label}</p>
        <span className={cn("grid size-8 place-items-center rounded-lg border", accents[accent])}>
          {icon}
        </span>
      </div>
      <p className="mt-4 text-[27px] font-semibold tracking-[-0.04em] text-ink">{value}</p>
      {hint ? <p className="mt-1 text-[11.5px] text-faint">{hint}</p> : null}
    </div>
  );
}
