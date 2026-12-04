import type {
  AiConfig,
  ConditionConfig,
  DelayConfig,
  HttpRequestConfig,
  HttpResult,
  TransformConfig,
  WorkflowGraph,
  WorkflowNode,
} from "../types";
import type { ExecuteServices, NodeResult } from "./contracts";
import { buildTemplateContext, resolveTemplates } from "./interpolate";

interface ExecuteNodeOptions {
  node: WorkflowNode;
  input: unknown;
  triggerInput: unknown;
  graph: WorkflowGraph;
  outputs: Map<string, unknown>;
  userId: string;
  runId: string;
  services: ExecuteServices;
}

function asString(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function asNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asHeaders(value: unknown): Record<string, string> {
  if (!value) return {};
  let candidate = value;
  if (typeof candidate === "string") {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      throw new Error("Headers must be a valid JSON object.");
    }
  }
  if (typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Headers must be an object of string values.");
  }
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(candidate as Record<string, unknown>)) {
    if (entry === null || entry === undefined) continue;
    result[key] = String(entry);
  }
  return result;
}

function httpFailure(result: HttpResult): string {
  const preview = asString(result.body).replace(/\s+/g, " ").slice(0, 280);
  return `HTTP ${result.status} from ${result.url}${preview ? ` — ${preview}` : ""}`;
}

export async function executeNode(options: ExecuteNodeOptions): Promise<NodeResult> {
  const { node, input, triggerInput, graph, outputs, userId, runId, services } = options;
  const context = buildTemplateContext({
    graph,
    triggerInput,
    currentInput: input,
    outputs,
    runId,
    now: services.now(),
  }) as Record<string, unknown>;

  switch (node.type) {
    case "manualTrigger":
    case "webhookTrigger":
    case "scheduleTrigger":
      return { output: input };

    case "httpRequest": {
      const config = node.config as unknown as HttpRequestConfig;
      const method = String(resolveTemplates(config.method ?? "GET", context)).toUpperCase() as
        | "GET"
        | "POST"
        | "PUT"
        | "PATCH"
        | "DELETE";
      const url = String(resolveTemplates(config.url ?? "", context)).trim();
      if (!url) throw new Error("HTTP URL is empty.");

      const resolvedHeaders = asHeaders(resolveTemplates(config.headers ?? {}, context));
      const credentialId = String(resolveTemplates(config.credentialId ?? "", context)).trim();
      if (credentialId) {
        const credential = await services.loadCredential(credentialId, userId);
        if (!credential) {
          throw new Error("The selected credential no longer exists.");
        }
        const { credentialHeaders } = await import("../credentials");
        Object.assign(resolvedHeaders, credentialHeaders(credential));
      }

      const resolvedBody = resolveTemplates(config.body ?? "", context);
      const body =
        resolvedBody === null || resolvedBody === undefined || resolvedBody === ""
          ? ""
          : typeof resolvedBody === "string"
            ? resolvedBody
            : JSON.stringify(resolvedBody);
      if (
        body &&
        !Object.keys(resolvedHeaders).some((key) => key.toLowerCase() === "content-type")
      ) {
        resolvedHeaders["Content-Type"] = "application/json";
      }

      const result = await services.requestHttp({
        method,
        url,
        headers: resolvedHeaders,
        body,
        timeoutMs: asNumber(config.timeoutMs, 10_000),
      });

      if (!result.ok && config.throwOnError !== false) {
        throw new Error(httpFailure(result));
      }
      return { output: result };
    }

    case "transform": {
      const config = node.config as unknown as TransformConfig;
      const result = services.runCode(String(config.code ?? ""), context);
      return {
        output: result.output,
        display: result.output,
        logs: result.logs,
      };
    }

    case "condition": {
      const config = node.config as unknown as ConditionConfig;
      const raw = String(config.expression ?? "").trim();
      if (!raw) throw new Error("Condition expression is empty.");

      const resolved = resolveTemplates(raw, context);
      let passed: boolean;
      if (typeof resolved === "boolean") {
        passed = resolved;
      } else if (typeof resolved === "number") {
        passed = resolved !== 0;
      } else if (raw.includes("{{")) {
        passed = Boolean(resolved);
      } else {
        passed = services.evaluateExpression(String(resolved), context);
      }

      return {
        output: input,
        branch: passed ? "true" : "false",
        display: {
          passed,
          branch: passed ? "true" : "false",
          expression: raw,
        },
      };
    }

    case "ai": {
      const config = node.config as unknown as AiConfig;
      const promptValue = resolveTemplates(config.prompt ?? "", context);
      const prompt = asString(promptValue).trim();
      if (!prompt) throw new Error("AI prompt is empty.");
      const system = asString(resolveTemplates(config.system ?? "", context)).trim();
      const model = asString(resolveTemplates(config.model ?? "", context)).trim();
      const result = await services.generateAi({
        system: system || "You are a concise automation assistant.",
        prompt,
        model: model || undefined,
      });
      return {
        output: result,
        display: result,
      };
    }

    case "delay": {
      const config = node.config as unknown as DelayConfig;
      const seconds = Math.min(60, Math.max(0, asNumber(config.seconds, 0)));
      if (seconds > 0) {
        await services.sleep(seconds * 1000);
      }
      return {
        output: input,
        display: { waitedMs: Math.round(seconds * 1000) },
      };
    }

    default:
      throw new Error(`Unsupported node type: ${(node as WorkflowNode).type}`);
  }
}

export function maxAttemptsForNode(node: WorkflowNode): number {
  if (node.type !== "httpRequest" && node.type !== "ai") return 1;
  const configured = Number(node.config?.maxAttempts ?? 1);
  return Math.min(5, Math.max(1, Number.isFinite(configured) ? configured : 1));
}
