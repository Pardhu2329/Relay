import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";

export function JsonView({
  value,
  label,
  className,
  maxHeight = "max-h-96",
}: {
  value: unknown;
  label?: string;
  className?: string;
  maxHeight?: string;
}) {
  let content: string;
  if (value === undefined) {
    content = "—";
  } else if (typeof value === "string") {
    content = value;
  } else {
    try {
      content = JSON.stringify(value, null, 2);
    } catch {
      content = String(value);
    }
  }

  if (content.length > 30_000) {
    content = `${content.slice(0, 30_000)}\n… truncated`;
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-line bg-[#090b0c]", className)}>
      {label ? (
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <span className="mono-label">{label}</span>
          <CopyButton value={content} label={`Copy ${label}`} />
        </div>
      ) : null}
      <pre
        className={cn(
          "overflow-auto p-3.5 font-mono text-[11.5px] leading-[1.65] text-[#b9c4bc]",
          maxHeight,
        )}
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}
