"use client";

import { GripVertical, Lock, Plus } from "lucide-react";
import { NodeIcon } from "@/components/node-icon";
import { isTriggerType, NODE_CATEGORIES, NODE_DEFINITIONS } from "@/lib/nodes";
import type { NodeType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NodePalette({
  hasTrigger,
  onAdd,
  className,
}: {
  hasTrigger: boolean;
  onAdd: (type: NodeType) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex h-full flex-col bg-panel/55", className)}>
      <div className="border-b border-line px-3.5 py-3">
        <p className="text-[11.5px] font-medium text-ink">Node palette</p>
        <p className="mt-0.5 text-[9.5px] text-faint">Click to add, or drag onto the canvas.</p>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {NODE_CATEGORIES.map((category) => (
          <div key={category.id} className="mb-5 last:mb-0">
            <p className="mono-label mb-1.5 px-1">{category.label}</p>
            <div className="space-y-1">
              {category.types.map((type) => {
                const definition = NODE_DEFINITIONS[type];
                const disabled = isTriggerType(type) && hasTrigger;
                return (
                  <button
                    key={type}
                    type="button"
                    draggable={!disabled}
                    onDragStart={(event) => {
                      if (disabled) {
                        event.preventDefault();
                        return;
                      }
                      event.dataTransfer.setData("application/relay-node", type);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => onAdd(type)}
                    disabled={disabled}
                    className={cn(
                      "group flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-2 text-left transition-all",
                      disabled
                        ? "cursor-not-allowed opacity-45"
                        : "hover:border-line hover:bg-white/[0.035] active:translate-y-px",
                    )}
                    title={
                      disabled ? "A workflow can only have one trigger." : definition.description
                    }
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-md border"
                      style={{
                        color: definition.color,
                        borderColor: `${definition.color}26`,
                        background: `${definition.color}10`,
                      }}
                    >
                      <NodeIcon type={type} className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] text-ink">
                        {definition.label}
                      </span>
                      <span className="block truncate text-[9px] text-faint">
                        {definition.category}
                      </span>
                    </span>
                    {disabled ? (
                      <Lock className="size-3 text-faint" />
                    ) : (
                      <>
                        <GripVertical className="size-3 text-faint/60 group-hover:hidden" />
                        <Plus className="hidden size-3 text-lime group-hover:block" />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-line px-3.5 py-3">
        <p className="font-mono text-[8.5px] leading-relaxed text-faint">
          Tip: drag from a node&apos;s right handle into another node&apos;s left handle to connect
          steps. Conditions expose true and false branches.
        </p>
      </div>
    </div>
  );
}
