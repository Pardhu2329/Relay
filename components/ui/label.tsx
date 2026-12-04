import type { LabelHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: generic label primitive; consumers provide htmlFor or wrap a control
    <label
      className={cn(
        "mb-1.5 block text-[11px] font-medium uppercase tracking-[0.09em] text-muted",
        className,
      )}
      {...props}
    />
  );
}

export function FieldHint({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("mt-1.5 text-[11.5px] leading-relaxed text-faint", className)}>{children}</p>
  );
}
