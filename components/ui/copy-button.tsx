"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function CopyButton({
  value,
  label,
  className,
  size = "icon",
}: {
  value: string;
  label?: string;
  className?: string;
  size?: "icon" | "sm";
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button
      variant="ghost"
      size={size}
      onClick={copy}
      className={cn("shrink-0", className)}
      title={copied ? "Copied" : (label ?? "Copy")}
      aria-label={copied ? "Copied" : (label ?? "Copy")}
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      {size === "sm" ? <span>{copied ? "Copied" : (label ?? "Copy")}</span> : null}
    </Button>
  );
}
