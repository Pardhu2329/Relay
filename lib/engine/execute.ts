import type { RunTrigger, WorkflowGraph, WorkflowNode } from "../types";
import type { ExecuteServices, NodeFinishStatus } from "./contracts";
import { getTriggerNode, topologicalOrder, validateGraph } from "./graph";
import { executeNode, maxAttemptsForNode } from "./nodes";

export class NodeExecutionError extends Error {
  node: WorkflowNode;
  attempt: number;

  constructor(node: WorkflowNode, attempt: number, message: string) {
    super(message);
    this.name = "NodeExecutionError";
    this.node = node;
    this.attempt = attempt;
  }
}

export interface NodeFinishPayload {
  node: WorkflowNode;
  status: NodeFinishStatus;
  attempt: number;
  durationMs: number;
  input?: unknown;
  output?: unknown;
  display?: unknown;
  error?: string;
  branch?: "true" | "false";
}

export interface ExecuteGraphCallbacks {
  onNodeStart?: (node: WorkflowNode, input: unknown, attempt: number) => void | Promise<void>;
  onNodeFinish?: (payload: NodeFinishPayload) => void | Promise<void>;
  onLog?: (event: {
    level: "info" | "warn" | "error";
    type: string;
    message: string;
    data?: unknown;
  }) => void | Promise<void>;
}

export interface ExecuteGraphOptions {
  graph: WorkflowGraph;
  trigger: RunTrigger;
  triggerInput: unknown;
  runId: string;
  userId: string;
  services: ExecuteServices;
  callbacks?: ExecuteGraphCallbacks;
}

export interface ExecuteGraphResult {
  output: unknown;
  executedNodeIds: string[];
  skippedNodeIds: string[];
}

function inputFromEdges(
  graph: WorkflowGraph,
  node: WorkflowNode,
  activeEdges: Set<string>,
  outputs: Map<string, unknown>,
): { hasInput: boolean; value: unknown } {
  const incoming = graph.edges.filter(
    (edge) => edge.target === node.id && activeEdges.has(edge.id),
  );
  if (incoming.length === 0) return { hasInput: false, value: undefined };

  if (incoming.length === 1) {
    const edge = incoming[0];
    return { hasInput: true, value: outputs.get(edge.source) };
  }

  const combined: Record<string, unknown> = {};
  const byId = new Map(graph.nodes.map((entry) => [entry.id, entry]));
  for (const edge of incoming) {
    const source = byId.get(edge.source);
    const key = source?.name || edge.source;
    let uniqueKey = key;
    let suffix = 2;
    while (Object.hasOwn(combined, uniqueKey)) {
      uniqueKey = `${key} ${suffix}`;
      suffix += 1;
    }
    combined[uniqueKey] = outputs.get(edge.source);
  }
  return { hasInput: true, value: combined };
}

function activateOutgoing(
  graph: WorkflowGraph,
  node: WorkflowNode,
  activeEdges: Set<string>,
  branch?: "true" | "false",
): void {
  for (const edge of graph.edges) {
    if (edge.source !== node.id) continue;
    if (node.type === "condition") {
      if (edge.sourceHandle === branch) activeEdges.add(edge.id);
    } else {
      activeEdges.add(edge.id);
    }
  }
}

export async function executeGraph(options: ExecuteGraphOptions): Promise<ExecuteGraphResult> {
  const { graph, triggerInput, runId, userId, services, callbacks } = options;
  const validationErrors = validateGraph(graph);
  if (validationErrors.length > 0) {
    throw new Error(`Invalid workflow: ${validationErrors.join(" ")}`);
  }

  const triggerNode = getTriggerNode(graph);
  if (!triggerNode) throw new Error("Workflow has no trigger node.");

  const order = topologicalOrder(graph);
  if (order.length !== graph.nodes.length) {
    throw new Error("Workflow graph is not a valid DAG.");
  }

  const outputs = new Map<string, unknown>();
  const activeEdges = new Set<string>();
  const executed: string[] = [];
  const skipped: string[] = [];
  let lastOutput: unknown = triggerInput;
  let failedNodeId: string | null = null;

  const notifyLog = async (event: {
    level: "info" | "warn" | "error";
    type: string;
    message: string;
    data?: unknown;
  }) => {
    await callbacks?.onLog?.(event);
  };

  try {
    for (const node of order) {
      if (node.id !== triggerNode.id) {
        const incoming = inputFromEdges(graph, node, activeEdges, outputs);
        if (!incoming.hasInput) {
          skipped.push(node.id);
          await callbacks?.onNodeFinish?.({
            node,
            status: "skipped",
            attempt: 1,
            durationMs: 0,
            error: "Branch was not taken.",
          });
          continue;
        }
      }

      const input =
        node.id === triggerNode.id
          ? triggerInput
          : inputFromEdges(graph, node, activeEdges, outputs).value;

      await callbacks?.onNodeStart?.(node, input, 1);
      await notifyLog({
        level: "info",
        type: "node.started",
        message: `Running ${node.name}`,
        data: { nodeId: node.id, nodeType: node.type },
      });

      const startedAt = services.now().getTime();
      const attempts = maxAttemptsForNode(node);
      let attempt = 0;
      let result: Awaited<ReturnType<typeof executeNode>> | null = null;
      let lastError = "Node failed.";

      while (attempt < attempts) {
        attempt += 1;
        if (attempt > 1) {
          await callbacks?.onNodeStart?.(node, input, attempt);
          await notifyLog({
            level: "warn",
            type: "node.retrying",
            message: `Retrying ${node.name} (attempt ${attempt}/${attempts})`,
            data: { nodeId: node.id, attempt },
          });
        }

        try {
          result = await executeNode({
            node,
            input,
            triggerInput,
            graph,
            outputs,
            userId,
            runId,
            services,
          });
          break;
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
          if (attempt < attempts) {
            await services.sleep(Math.min(2000, 200 * 2 ** (attempt - 1)));
            continue;
          }

          const durationMs = Math.max(0, services.now().getTime() - startedAt);
          await callbacks?.onNodeFinish?.({
            node,
            status: "failed",
            attempt,
            durationMs,
            input,
            error: lastError,
          });
          await notifyLog({
            level: "error",
            type: "node.failed",
            message: `${node.name} failed: ${lastError}`,
            data: { nodeId: node.id, attempt },
          });
          failedNodeId = node.id;
          throw new NodeExecutionError(node, attempt, lastError);
        }
      }

      if (!result) {
        throw new NodeExecutionError(node, attempt, lastError);
      }

      const durationMs = Math.max(0, services.now().getTime() - startedAt);
      outputs.set(node.id, result.output);
      executed.push(node.id);
      lastOutput = result.output;

      for (const log of result.logs ?? []) {
        await notifyLog({
          level: "info",
          type: "node.log",
          message: log,
          data: { nodeId: node.id },
        });
      }

      await callbacks?.onNodeFinish?.({
        node,
        status: "success",
        attempt,
        durationMs,
        input,
        output: result.output,
        display: result.display,
        branch: result.branch,
      });
      await notifyLog({
        level: "info",
        type: "node.succeeded",
        message: `${node.name} completed in ${durationMs}ms`,
        data: { nodeId: node.id, durationMs, branch: result.branch },
      });

      activateOutgoing(graph, node, activeEdges, result.branch);
    }

    return { output: lastOutput, executedNodeIds: executed, skippedNodeIds: skipped };
  } catch (error) {
    const failedId = error instanceof NodeExecutionError ? error.node.id : failedNodeId;
    for (const node of graph.nodes) {
      if (outputs.has(node.id) || node.id === failedId) continue;
      skipped.push(node.id);
      await callbacks?.onNodeFinish?.({
        node,
        status: "skipped",
        attempt: 1,
        durationMs: 0,
        error: "Skipped because an earlier step failed.",
      });
    }
    throw error;
  }
}
