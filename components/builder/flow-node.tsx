"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";
import { AlertCircle, Check, CircleDashed, Loader2, Play } from "lucide-react";
import { memo } from "react";
import { NodeIcon } from "@/components/node-icon";
import { isTriggerType, nodeDefinition, summarizeNode } from "@/lib/nodes";
import { cn } from "@/lib/utils";
import type { RelayFlowNode } from "./types";

export const RelayNode = memo(function RelayNode({ data, selected }: NodeProps<RelayFlowNode>) {
  const { node, runStatus } = data;
  const definition = nodeDefinition(node.type);
  const trigger = isTriggerType(node.type);
  const condition = node.type === "condition";

  return (
    <div
      className={cn(
        "group relative w-[214px] rounded-xl border bg-[#0f1214] shadow-[0_16px_40px_-18px_rgba(0,0,0,0.9)] transition-[border-color,box-shadow] duration-150",
        selected
          ? "border-lime/55 shadow-[0_0_0_1px_rgba(201,242,107,0.18),0_20px_50px_-18px_rgba(0,0,0,0.9)]"
          : "border-line-strong/80 hover:border-[#454f55]",
        runStatus === "running" &&
          "border-lime/70 shadow-[0_0_0_1px_rgba(201,242,107,0.2),0_0_38px_-12px_rgba(201,242,107,0.35)]",
        runStatus === "failed" && "border-danger/60",
      )}
    >
      {!trigger ? (
        <Handle
          type="target"
          position={Position.Left}
          className="!bg-[#0b0c0d]"
          aria-label="Input"
        />
      ) : null}

      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className="grid size-6 place-items-center rounded-md border"
            style={{
              color: definition.color,
              borderColor: `${definition.color}2e`,
              background: `${definition.color}12`,
            }}
          >
            <NodeIcon type={node.type} className="size-3" />
          </span>
          <div className="flex items-center gap-1.5">
            {runStatus ? <RunStatusIcon status={runStatus} /> : null}
            <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-faint">
              {trigger ? "trigger" : definition.category}
            </span>
          </div>
        </div>

        <p className="mt-2.5 truncate text-[12px] font-medium leading-tight text-ink">
          {node.name}
        </p>
        <p className="mt-1 truncate font-mono text-[8.5px] leading-relaxed text-faint">
          {summarizeNode(node)}
        </p>
      </div>

      {trigger ? (
        <div className="flex items-center gap-1 border-t border-line/70 px-3 py-1.5">
          <Play className="size-2.5 text-lime" />
          <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
            starts the run
          </span>
        </div>
      ) : null}

      {condition ? (
        <>
          <span className="pointer-events-none absolute -right-[26px] top-[27%] font-mono text-[8px] uppercase tracking-[0.06em] text-success">
            true
          </span>
          <span className="pointer-events-none absolute -right-[28px] top-[60%] font-mono text-[8px] uppercase tracking-[0.06em] text-danger/80">
            false
          </span>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            style={{ top: "35%", background: "#0b0c0d", borderColor: "#7ee2a8" }}
            aria-label="True branch"
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            style={{ top: "68%", background: "#0b0c0d", borderColor: "#ff7a7a" }}
            aria-label="False branch"
          />
        </>
      ) : (
        <Handle
          type="source"
          position={Position.Right}
          className="!bg-[#0b0c0d]"
          aria-label="Output"
        />
      )}
    </div>
  );
});

function RunStatusIcon({ status }: { status: NonNullable<RelayFlowNode["data"]["runStatus"]> }) {
  if (status === "running") return <Loader2 className="size-3 animate-spin text-lime" />;
  if (status === "success")
    return (
      <span className="grid size-3.5 place-items-center rounded-full bg-success/15">
        <Check className="size-2.5 text-success" />
      </span>
    );
  if (status === "failed") return <AlertCircle className="size-3.5 text-danger" />;
  if (status === "skipped") return <CircleDashed className="size-3.5 text-faint" />;
  return <CircleDashed className="size-3.5 text-faint/70" />;
}
