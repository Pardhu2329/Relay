import { isValidCron, isValidTimezone } from "../cron";
import { isTriggerType } from "../nodes";
import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from "../types";

export interface GraphValidationOptions {
  checkSchedule?: boolean;
}

export function validateGraph(
  graph: WorkflowGraph,
  options: GraphValidationOptions = {},
): string[] {
  const errors: string[] = [];
  const { nodes, edges } = graph;
  const checkSchedule = options.checkSchedule ?? true;

  if (!Array.isArray(nodes) || nodes.length === 0) {
    return ["Workflow needs at least one node."];
  }

  const nodeIds = new Set<string>();
  for (const node of nodes) {
    if (!node.id) {
      errors.push("Every node needs an id.");
      continue;
    }
    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id: ${node.id}`);
    }
    nodeIds.add(node.id);

    if (!node.name?.trim()) {
      errors.push(`Node ${node.id} needs a name.`);
    }

    if (!Number.isFinite(node.position?.x) || !Number.isFinite(node.position?.y)) {
      errors.push(`Node “${node.name}” has an invalid position.`);
    }
  }

  const triggers = nodes.filter((node) => isTriggerType(node.type));
  if (triggers.length !== 1) {
    errors.push("A workflow needs exactly one trigger node.");
  }

  const edgeIds = new Set<string>();
  for (const edge of edges) {
    if (!edge.id) {
      errors.push("Every edge needs an id.");
    } else if (edgeIds.has(edge.id)) {
      errors.push(`Duplicate edge id: ${edge.id}`);
    }
    edgeIds.add(edge.id);

    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      errors.push("An edge points to a node that does not exist.");
    }
    if (edge.source === edge.target) {
      errors.push("A node cannot connect to itself.");
    }
  }

  const incoming = new Map<string, WorkflowEdge[]>();
  const outgoing = new Map<string, WorkflowEdge[]>();
  for (const node of nodes) {
    incoming.set(node.id, []);
    outgoing.set(node.id, []);
  }
  for (const edge of edges) {
    incoming.get(edge.target)?.push(edge);
    outgoing.get(edge.source)?.push(edge);
  }

  if (triggers.length === 1) {
    const trigger = triggers[0];
    if ((incoming.get(trigger.id)?.length ?? 0) > 0) {
      errors.push("The trigger node cannot have incoming connections.");
    }

    const reachable = new Set<string>();
    const queue = [trigger.id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || reachable.has(current)) continue;
      reachable.add(current);
      for (const edge of outgoing.get(current) ?? []) {
        queue.push(edge.target);
      }
    }
    for (const node of nodes) {
      if (!reachable.has(node.id)) {
        errors.push(`Node “${node.name}” is not connected to the trigger.`);
      }
    }
  }

  for (const node of nodes) {
    for (const edge of outgoing.get(node.id) ?? []) {
      if (node.type === "condition") {
        if (edge.sourceHandle !== "true" && edge.sourceHandle !== "false") {
          errors.push(`Condition “${node.name}” can only branch to true or false.`);
        }
      } else if (edge.sourceHandle === "true" || edge.sourceHandle === "false") {
        errors.push(`Node “${node.name}” does not have branches.`);
      }
    }
  }

  if (triggers.length === 1 && hasCycle(nodes, edges)) {
    errors.push("The workflow contains a cycle. Connections must move in one direction.");
  }

  if (checkSchedule) {
    for (const node of nodes) {
      if (node.type === "scheduleTrigger") {
        const cron = String(node.config?.cron ?? "");
        const timezone = String(node.config?.timezone ?? "UTC");
        if (!isValidTimezone(timezone)) {
          errors.push(`Schedule “${node.name}” has an invalid timezone.`);
        } else if (!isValidCron(cron, timezone)) {
          errors.push(`Schedule “${node.name}” has an invalid cron expression.`);
        }
      }
      if (node.type === "httpRequest") {
        const url = String(node.config?.url ?? "");
        if (!url.trim()) errors.push(`HTTP node “${node.name}” needs a URL.`);
      }
      if (node.type === "condition") {
        const expression = String(node.config?.expression ?? "");
        if (!expression.trim()) errors.push(`Condition “${node.name}” needs an expression.`);
      }
      if (node.type === "transform") {
        const code = String(node.config?.code ?? "");
        if (!code.trim()) errors.push(`Code node “${node.name}” needs a snippet.`);
      }
      if (node.type === "delay") {
        const seconds = Number(node.config?.seconds ?? 0);
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 60) {
          errors.push(`Wait node “${node.name}” must be between 0 and 60 seconds.`);
        }
      }
    }
  }

  return [...new Set(errors)];
}

export function hasCycle(nodes: WorkflowNode[], edges: WorkflowEdge[]): boolean {
  const indegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const node of nodes) {
    indegree.set(node.id, 0);
    outgoing.set(node.id, []);
  }
  for (const edge of edges) {
    if (!indegree.has(edge.target)) continue;
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  }

  const queue = [...indegree.entries()].filter(([, value]) => value === 0).map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id) continue;
    visited += 1;
    for (const target of outgoing.get(id) ?? []) {
      const next = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, next);
      if (next === 0) queue.push(target);
    }
  }
  return visited !== nodes.length;
}

export function topologicalOrder(graph: WorkflowGraph): WorkflowNode[] {
  const indegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));

  for (const node of graph.nodes) {
    indegree.set(node.id, 0);
    outgoing.set(node.id, []);
  }
  for (const edge of graph.edges) {
    if (!byId.has(edge.target) || !byId.has(edge.source)) continue;
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  }

  const queue = graph.nodes.filter((node) => (indegree.get(node.id) ?? 0) === 0);
  const ordered: WorkflowNode[] = [];
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node) continue;
    ordered.push(node);
    for (const target of outgoing.get(node.id) ?? []) {
      const next = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, next);
      if (next === 0) {
        const targetNode = byId.get(target);
        if (targetNode) queue.push(targetNode);
      }
    }
  }
  return ordered;
}

export function getTriggerNode(graph: WorkflowGraph): WorkflowNode | undefined {
  return graph.nodes.find((node) => isTriggerType(node.type));
}

export function nodeMap(graph: WorkflowGraph): Map<string, WorkflowNode> {
  return new Map(graph.nodes.map((node) => [node.id, node]));
}
