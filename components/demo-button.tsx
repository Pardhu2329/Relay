"use client";

import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "./ui/button";

export function DemoButton({
  label = "Explore the live demo",
  className,
  variant = "primary",
  size = "md",
  icon = "arrow",
}: {
  label?: string;
  className?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  icon?: "arrow" | "sparkles";
}) {
  const [loading, setLoading] = useState(false);

  async function startDemo() {
    setLoading(true);
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create the demo workspace.");
      }
      toast.success("Demo workspace ready", {
        description: "Loading sample workflows and run history…",
      });
      window.location.assign("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <Button
      variant={variant}
      size={size}
      onClick={startDemo}
      disabled={loading}
      className={cn("group", className)}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" />
      ) : icon === "sparkles" ? (
        <Sparkles className="size-4" />
      ) : null}
      {loading ? "Preparing workspace…" : label}
      {!loading && icon === "arrow" ? (
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      ) : null}
    </Button>
  );
}
