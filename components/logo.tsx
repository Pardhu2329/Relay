import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  size = "md",
  href = "/",
  className,
  showWordmark = true,
}: {
  size?: "sm" | "md" | "lg";
  href?: string;
  className?: string;
  showWordmark?: boolean;
}) {
  const dimensions = {
    sm: { mark: "size-6", word: "text-[15px]" },
    md: { mark: "size-7", word: "text-[16.5px]" },
    lg: { mark: "size-9", word: "text-xl" },
  }[size];

  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 text-ink", className)}
      aria-label="Relay home"
    >
      <span
        className={cn(
          "relative grid place-items-center rounded-[8px] bg-lime text-[#070809] shadow-[0_0_24px_-8px_rgba(201,242,107,0.55)]",
          dimensions.mark,
        )}
      >
        <svg viewBox="0 0 24 24" fill="none" className="size-[72%]">
          <title>Relay</title>
          <path
            d="M6 7.5h4.9a4.5 4.5 0 0 1 0 9H6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="6" cy="7.5" r="2.1" fill="currentColor" />
          <circle cx="6" cy="16.5" r="2.1" fill="currentColor" />
          <circle cx="15.7" cy="12" r="1.8" fill="currentColor" />
        </svg>
      </span>
      {showWordmark ? (
        <span className={cn("font-semibold tracking-[-0.035em]", dimensions.word)}>relay</span>
      ) : null}
    </Link>
  );
}
