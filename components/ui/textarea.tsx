import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-lg border border-line bg-[#0a0c0d] px-3 py-2.5 text-[13px] leading-relaxed text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] transition placeholder:text-faint/80 hover:border-line-strong focus:border-lime/45 focus:outline-none focus:ring-2 focus:ring-lime/10",
        "font-sans resize-y",
        invalid && "border-danger/60 focus:border-danger/70 focus:ring-danger/10",
        className,
      )}
      {...props}
    />
  );
});
