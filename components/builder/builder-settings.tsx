"use client";

import { AlertTriangle, Play, Trash2 } from "lucide-react";
import { WorkflowStatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isTriggerType, nodeDefinition } from "@/lib/nodes";
import type { WorkflowGraph, WorkflowStatus } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export function BuilderSettings({
  description,
  status,
  graph,
  updatedAt,
  validationErrors,
  onDescriptionChange,
  onTestInput,
  onDelete,
}: {
  description: string;
  status: WorkflowStatus;
  graph: WorkflowGraph;
  updatedAt: string;
  validationErrors: string[];
  onDescriptionChange: (value: string) => void;
  onTestInput: () => void;
  onDelete: () => void;
}) {
  const trigger = graph.nodes.find((node) => isTriggerType(node.type));
  const triggerDefinition = trigger ? nodeDefinition(trigger.type) : null;

  return (
    <div className="flex h-full flex-col bg-panel/55">
      <div className="border-b border-line px-4 py-3.5">
        <p className="text-[12px] font-medium text-ink">Workflow settings</p>
        <p className="mt-0.5 text-[9.5px] text-faint">
          Select a node on the canvas to edit its configuration.
        </p>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <div>
          <Label htmlFor="workflow-description">Description</Label>
          <Textarea
            id="workflow-description"
            value={description}
            onChange={(event) => onDescriptionChange(event.target.value)}
            placeholder="What does this workflow do?"
            className="min-h-[90px] text-[11.5px]"
            maxLength={300}
          />
        </div>

        <div className="rounded-lg border border-line bg-black/15 p-3">
          <div className="flex items-center justify-between">
            <p className="mono-label">Status</p>
            <WorkflowStatusBadge status={status} />
          </div>
          <div className="mt-3 space-y-2 text-[10.5px]">
            <div className="flex items-center justify-between">
              <span className="text-faint">Trigger</span>
              <span className="text-muted">{triggerDefinition?.label ?? "Missing"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-faint">Nodes</span>
              <span className="font-mono text-muted">{graph.nodes.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-faint">Updated</span>
              <span className="font-mono text-[9px] text-muted">{formatDate(updatedAt)}</span>
            </div>
          </div>
          <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={onTestInput}>
            <Play className="size-3" /> Edit manual test payload
          </Button>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <p className="mono-label">Validation</p>
            {validationErrors.length === 0 ? (
              <Badge variant="success" dot>
                ready
              </Badge>
            ) : (
              <Badge variant="danger" dot>
                {validationErrors.length} issue{validationErrors.length === 1 ? "" : "s"}
              </Badge>
            )}
          </div>
          {validationErrors.length === 0 ? (
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
              The graph has one trigger, no cycles, and every node is reachable. Save to persist
              changes.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {validationErrors.slice(0, 5).map((error) => (
                <li
                  key={error}
                  className="flex items-start gap-1.5 rounded-md border border-danger/15 bg-danger/[0.04] px-2 py-1.5 text-[9.5px] leading-relaxed text-danger/90"
                >
                  <AlertTriangle className="mt-0.5 size-2.5 shrink-0" />
                  {error}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-line bg-black/15 p-3">
          <p className="mono-label">Execution model</p>
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            Runs enter a Postgres queue, are claimed by a worker with{" "}
            <code className="font-mono text-muted">SKIP LOCKED</code>, and execute in topological
            order. Condition branches deactivate the untaken path.
          </p>
        </div>
      </div>

      <div className="border-t border-line p-3">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-[10.5px] text-faint hover:text-danger"
          onClick={onDelete}
        >
          <Trash2 className="size-3" /> Delete this workflow
        </Button>
      </div>
    </div>
  );
}
