export const NODE_TYPES = [
  "manualTrigger",
  "webhookTrigger",
  "scheduleTrigger",
  "httpRequest",
  "transform",
  "condition",
  "ai",
  "delay",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export const TRIGGER_NODE_TYPES = ["manualTrigger", "webhookTrigger", "scheduleTrigger"] as const;

export type TriggerNodeType = (typeof TRIGGER_NODE_TYPES)[number];

export const RUN_TRIGGERS = ["manual", "webhook", "schedule", "retry"] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export type WorkflowStatus = "draft" | "active" | "paused";
export type RunStatus = "queued" | "running" | "success" | "failed";
export type NodeRunStatus = "pending" | "running" | "success" | "failed" | "skipped";
export type EventLevel = "info" | "warn" | "error";

export interface NodePosition {
  x: number;
  y: number;
}

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: NodePosition;
  config: NodeConfig;
}

export type NodeConfig = Record<string, unknown>;

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: "true" | "false" | null;
  label?: string | null;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface HttpRequestConfig extends NodeConfig {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body: string;
  credentialId: string;
  timeoutMs: number;
  throwOnError: boolean;
  maxAttempts: number;
}

export interface TransformConfig extends NodeConfig {
  code: string;
}

export interface ConditionConfig extends NodeConfig {
  expression: string;
}

export interface AiConfig extends NodeConfig {
  system: string;
  prompt: string;
  model: string;
  maxAttempts: number;
}

export interface DelayConfig extends NodeConfig {
  seconds: number;
}

export interface ScheduleConfig extends NodeConfig {
  cron: string;
  timezone: string;
}

export interface WebhookConfig extends NodeConfig {
  token: string;
  secret: string;
}

export interface HttpResult {
  status: number;
  ok: boolean;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  durationMs: number;
  truncated?: boolean;
}

export interface AiResult {
  text: string;
  model: string;
  simulated: boolean;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface CredentialPayload {
  type: "bearer" | "basic" | "apiKey";
  data: Record<string, string>;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface WorkflowWithMeta {
  id: string;
  name: string;
  description: string;
  status: WorkflowStatus;
  graph: WorkflowGraph;
  webhookToken: string | null;
  lastRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  runCount: number;
  successRate: number | null;
}

export interface RunSummary {
  id: string;
  workflowId: string;
  workflowName: string;
  status: RunStatus;
  trigger: RunTrigger;
  durationMs: number | null;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface NodeRunRecord {
  id: string;
  runId: string;
  nodeId: string;
  nodeType: NodeType;
  nodeName: string;
  status: NodeRunStatus;
  attempt: number;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  durationMs: number | null;
}

export interface RunEventRecord {
  id: number;
  runId: string;
  level: EventLevel;
  type: string;
  message: string;
  data: unknown;
  createdAt: Date;
}

export interface RunDetail {
  run: {
    id: string;
    workflowId: string;
    workflowName: string;
    status: RunStatus;
    trigger: RunTrigger;
    input: unknown;
    output: unknown;
    error: string | null;
    durationMs: number | null;
    createdAt: Date;
    startedAt: Date | null;
    finishedAt: Date | null;
  };
  nodeRuns: NodeRunRecord[];
  events: RunEventRecord[];
}
