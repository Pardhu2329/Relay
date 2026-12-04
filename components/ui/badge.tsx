import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "neutral" | "lime" | "violet" | "sky" | "rose" | "amber" | "danger" | "success";

const variants: Record<BadgeVariant, string> = {
  neutral: "border-line bg-white/[0.04] text-muted",
  lime: "border-lime/20 bg-lime/10 text-lime",
  violet: "border-violet/20 bg-violet/10 text-violet",
  sky: "border-sky/20 bg-sky/10 text-sky",
  rose: "border-rose/20 bg-rose/10 text-rose",
  amber: "border-amber/20 bg-amber/10 text-amber",
  danger: "border-danger/25 bg-danger/10 text-danger",
  success: "border-success/20 bg-success/10 text-success",
};

export function Badge({
  children,
  variant = "neutral",
  className,
  dot = false,
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em]",
        variants[variant],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
