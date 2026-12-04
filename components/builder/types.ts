import type { Node } from "@xyflow/react";
import type {
  EventLevel,
  NodeRunStatus,
  NodeType,
  RunStatus,
  RunTrigger,
  WorkflowGraph,
  WorkflowStatus,
} from "@/lib/types";

export interface BuilderNodeData extends Record<string, unknown> {
  node: import("@/lib/types").WorkflowNode;
  runStatus?: NodeRunStatus;
}

export type RelayFlowNode = Node<BuilderNodeData, "relay">;

export interface BuilderWorkflow {
  id: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  graph: WorkflowGraph;
  webhookToken: string | null;
  updatedAt: string;
}

export interface BuilderCredential {
  id: string;
  name: string;
  type: "bearer" | "basic" | "apiKey";
}

export interface BuilderRunEvent {
  id: number;
  level: EventLevel;
  type: string;
  message: string;
  data?: unknown;
  createdAt: string;
}

export interface BuilderNodeRun {
  nodeId: string;
  nodeName: string;
  nodeType: NodeType;
  status: NodeRunStatus;
  attempt: number;
  durationMs: number | null;
  error: string | null;
}

export interface BuilderRun {
  id: string;
  status: RunStatus;
  trigger: RunTrigger;
  durationMs: number | null;
  error: string | null;
  createdAt: string;
  output: unknown;
  events: BuilderRunEvent[];
  nodeRuns: BuilderNodeRun[];
}

export interface ValidationIssue {
  message: string;
}
