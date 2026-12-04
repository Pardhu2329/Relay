import type { NodeRunStatus, RunStatus, WorkflowStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";

const workflowVariants = {
  active: "success",
  paused: "amber",
  draft: "neutral",
} as const;

export function WorkflowStatusBadge({
  status,
  className,
}: {
  status: WorkflowStatus;
  className?: string;
}) {
  return (
    <Badge variant={workflowVariants[status]} dot className={className}>
      {status}
    </Badge>
  );
}

const runVariants = {
  queued: "sky",
  running: "lime",
  success: "success",
  failed: "danger",
} as const;

export function RunStatusBadge({ status, className }: { status: RunStatus; className?: string }) {
  return (
    <Badge
      variant={runVariants[status]}
      dot
      className={cn(status === "running" && "animate-pulse", className)}
    >
      {status === "success" ? "succeeded" : status}
    </Badge>
  );
}

const nodeVariants = {
  pending: "neutral",
  running: "lime",
  success: "success",
  failed: "danger",
  skipped: "neutral",
} as const;

export function NodeStatusBadge({
  status,
  className,
}: {
  status: NodeRunStatus;
  className?: string;
}) {
  return (
    <Badge
      variant={nodeVariants[status]}
      dot
      className={cn(
        status === "skipped" && "border-line/60 bg-transparent text-faint",
        status === "pending" && "border-line/60 bg-transparent text-faint",
        className,
      )}
    >
      {status}
    </Badge>
  );
}

export function TriggerBadge({ trigger }: { trigger: string }) {
  const variant =
    trigger === "webhook"
      ? "sky"
      : trigger === "schedule"
        ? "violet"
        : trigger === "retry"
          ? "amber"
          : "neutral";
  return (
    <Badge variant={variant} className="normal-case tracking-normal">
      {trigger}
    </Badge>
  );
}
