import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "subtle";
type ButtonSize = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime/60 active:translate-y-px";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-lime text-[#0a0e05] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:bg-lime-bright",
  secondary: "border border-line bg-raised text-ink hover:border-line-strong hover:bg-overlay",
  outline:
    "border border-line-strong bg-transparent text-ink hover:border-[#4a5359] hover:bg-white/[0.04]",
  ghost: "text-muted hover:bg-white/[0.05] hover:text-ink",
  danger:
    "border border-danger/25 bg-danger/10 text-danger hover:border-danger/40 hover:bg-danger/15",
  subtle: "bg-white/[0.055] text-ink hover:bg-white/[0.09]",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-9.5 px-4 text-[13px]",
  lg: "h-11 px-5 text-[13.5px]",
  icon: "h-9 w-9 p-0",
};

export function buttonVariants(options?: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  return cn(
    base,
    variants[options?.variant ?? "secondary"],
    sizes[options?.size ?? "md"],
    options?.className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "secondary", size = "md", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
});
