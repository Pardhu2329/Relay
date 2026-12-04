import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-10 w-full rounded-lg border border-line bg-[#0a0c0d] px-3 text-[13px] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] transition placeholder:text-faint/80 hover:border-line-strong focus:border-lime/45 focus:outline-none focus:ring-2 focus:ring-lime/10 disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-danger/60 focus:border-danger/70 focus:ring-danger/10",
        className,
      )}
      {...props}
    />
  );
});
