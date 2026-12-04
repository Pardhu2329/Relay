"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { RunStatus } from "@/lib/types";

export function RunAutoRefresh({ status }: { status: RunStatus }) {
  const router = useRouter();
  const active = status === "queued" || status === "running";

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => {
      router.refresh();
    }, 2200);
    return () => window.clearInterval(interval);
  }, [active, router]);

  if (!active) return null;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-lime/20 bg-lime/10 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-lime">
      <RefreshCw className="size-2.5 animate-spin" />
      live · refreshing
    </span>
  );
}

export function RunQueuedHint({ status }: { status: RunStatus }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (status !== "queued") return;
    const timer = window.setTimeout(() => setShow(true), 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  if (status !== "queued" || !show) return null;

  return (
    <div className="rounded-lg border border-amber/20 bg-amber/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-amber">
      This run has been queued for a while. Make sure the worker is running with{" "}
      <code className="rounded border border-amber/20 bg-black/30 px-1 py-0.5 font-mono text-[10px]">
        npm run dev:worker
      </code>
      .
    </div>
  );
}

export function RetryRunButton({ runId, disabled }: { runId: string; disabled?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function retry() {
    setLoading(true);
    try {
      const response = await fetch(`/api/runs/${runId}/retry`, { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not retry the run.");
      router.push(`/runs/${payload.runId}`);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not retry the run.");
      setLoading(false);
    }
  }

  return (
    <Button variant="secondary" onClick={retry} disabled={loading || disabled}>
      {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
      {loading ? "Queuing…" : "Run again"}
    </Button>
  );
}
