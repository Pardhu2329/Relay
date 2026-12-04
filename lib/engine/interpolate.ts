import type { WorkflowGraph, WorkflowNode } from "../types";

const TEMPLATE_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;

export function resolvePath(path: string, context: unknown): unknown {
  const parts = path
    .replace(/\[["']?([^"'[\]]+)["']?\]/g, ".$1")
    .split(".")
    .map((part) => part.trim())
    .filter(Boolean);

  let current: unknown = context;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const index = Number(part);
      if (!Number.isInteger(index)) return undefined;
      current = current[index];
      continue;
    }
    if (typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function resolveTemplates<T>(value: T, context: Record<string, unknown>): T {
  if (typeof value === "string") {
    const matches = [...value.matchAll(TEMPLATE_PATTERN)];
    if (matches.length === 0) return value as T;

    if (matches.length === 1 && matches[0][0] === value && matches[0][1] !== undefined) {
      return resolvePath(matches[0][1], context) as T;
    }

    const replaced = value.replace(TEMPLATE_PATTERN, (_match, expression: string) => {
      return stringifyValue(resolvePath(expression, context));
    });
    return replaced as T;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => resolveTemplates(entry, context)) as T;
  }

  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = resolveTemplates(entry, context);
    }
    return result as T;
  }

  return value;
}

export function toStepKey(name: string, used: Set<string>): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim();

  const parts = cleaned
    .split(/(?<=[a-z0-9])(?=[A-Z])|[\s_-]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const base = parts
    .map((part, index) => {
      const lower = part.toLowerCase();
      if (index === 0) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");

  let candidate = base || "step";
  if (/^\d/.test(candidate)) candidate = `step${candidate}`;
  if (candidate === "input" || candidate === "trigger" || candidate === "steps") {
    candidate = `${candidate}Step`;
  }

  let suffix = 2;
  let unique = candidate;
  while (used.has(unique)) {
    unique = `${candidate}${suffix}`;
    suffix += 1;
  }
  used.add(unique);
  return unique;
}

export function buildTemplateContext(options: {
  graph: WorkflowGraph;
  triggerInput: unknown;
  currentInput: unknown;
  outputs: Map<string, unknown>;
  runId?: string;
  now?: Date;
}): Record<string, unknown> {
  const { graph, triggerInput, currentInput, outputs, runId, now } = options;
  const steps: Record<string, unknown> = {};
  const nodes: Record<string, unknown> = {};
  const usedKeys = new Set<string>();
  const stepKeys = new Map<string, string>();

  for (const node of graph.nodes) {
    const key = toStepKey(node.name, usedKeys);
    stepKeys.set(node.id, key);
    if (outputs.has(node.id)) {
      steps[key] = outputs.get(node.id);
      nodes[node.id] = outputs.get(node.id);
    }
  }

  return {
    input: currentInput,
    $input: currentInput,
    trigger: triggerInput,
    $trigger: triggerInput,
    steps,
    $steps: steps,
    nodes,
    $nodes: nodes,
    run: { id: runId ?? "preview" },
    now: (now ?? new Date()).toISOString(),
  };
}

export function upstreamNodes(graph: WorkflowGraph, node: WorkflowNode): WorkflowNode[] {
  const byId = new Map(graph.nodes.map((entry) => [entry.id, entry]));
  const upstream: WorkflowNode[] = [];
  const queue = graph.edges.filter((edge) => edge.target === node.id).map((edge) => edge.source);
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const found = byId.get(id);
    if (found) upstream.push(found);
    for (const edge of graph.edges.filter((entry) => entry.target === id)) {
      queue.push(edge.source);
    }
  }
  return upstream;
}

export function stepReference(graph: WorkflowGraph, node: WorkflowNode): string | null {
  const used = new Set<string>();
  for (const entry of graph.nodes) {
    const key = toStepKey(entry.name, used);
    if (entry.id === node.id) return `{{ steps.${key} }}`;
  }
  return null;
}
