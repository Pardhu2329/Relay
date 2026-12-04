import type { NodePosition, NodeType, WorkflowNode } from "./types";
import { TRIGGER_NODE_TYPES } from "./types";

export interface NodeDefinition {
  type: NodeType;
  label: string;
  description: string;
  category: "trigger" | "action" | "logic";
  icon: string;
  color: string;
  defaultConfig: Record<string, unknown>;
}

export const NODE_DEFINITIONS: Record<NodeType, NodeDefinition> = {
  manualTrigger: {
    type: "manualTrigger",
    label: "Manual trigger",
    description: "Start the workflow on demand from the builder.",
    category: "trigger",
    icon: "MousePointerClick",
    color: "#7dd3fc",
    defaultConfig: {},
  },
  webhookTrigger: {
    type: "webhookTrigger",
    label: "Webhook trigger",
    description: "Start when an external service POSTs to a unique URL.",
    category: "trigger",
    icon: "Webhook",
    color: "#38bdf8",
    defaultConfig: {
      token: "",
      secret: "",
    },
  },
  scheduleTrigger: {
    type: "scheduleTrigger",
    label: "Schedule trigger",
    description: "Start on a cron schedule in the timezone you choose.",
    category: "trigger",
    icon: "Clock3",
    color: "#60a5fa",
    defaultConfig: {
      cron: "*/15 * * * *",
      timezone: "UTC",
    },
  },
  httpRequest: {
    type: "httpRequest",
    label: "HTTP request",
    description: "Call any HTTP API with templated URL, headers, and body.",
    category: "action",
    icon: "Globe2",
    color: "#93c5fd",
    defaultConfig: {
      method: "GET",
      url: "https://api.example.com/health",
      headers: {
        Accept: "application/json",
      },
      body: "",
      credentialId: "",
      timeoutMs: 10000,
      throwOnError: true,
      maxAttempts: 3,
    },
  },
  transform: {
    type: "transform",
    label: "Code",
    description: "Shape data with a sandboxed JavaScript snippet.",
    category: "action",
    icon: "Braces",
    color: "#fbbf24",
    defaultConfig: {
      code: "return {\n  ...input,\n  processedAt: new Date().toISOString(),\n};",
    },
  },
  condition: {
    type: "condition",
    label: "Condition",
    description: "Route the run down a true or false branch.",
    category: "logic",
    icon: "GitBranch",
    color: "#f472b6",
    defaultConfig: {
      expression: "input.ok === true",
    },
  },
  ai: {
    type: "ai",
    label: "AI step",
    description: "Summarize, classify, or draft with an OpenAI-compatible model.",
    category: "action",
    icon: "Sparkles",
    color: "#a78bfa",
    defaultConfig: {
      system: "You are a concise automation assistant.",
      prompt: "Summarize the following data:\n\n{{ input }}",
      model: "",
      maxAttempts: 2,
    },
  },
  delay: {
    type: "delay",
    label: "Wait",
    description: "Pause the run for a fixed number of seconds.",
    category: "logic",
    icon: "Timer",
    color: "#94a3b8",
    defaultConfig: {
      seconds: 5,
    },
  },
};

export const NODE_CATEGORIES = [
  {
    id: "trigger" as const,
    label: "Triggers",
    types: TRIGGER_NODE_TYPES,
  },
  {
    id: "action" as const,
    label: "Actions",
    types: ["httpRequest", "transform", "ai"] as NodeType[],
  },
  {
    id: "logic" as const,
    label: "Logic",
    types: ["condition", "delay"] as NodeType[],
  },
];

export function isTriggerType(type: NodeType): boolean {
  return (TRIGGER_NODE_TYPES as readonly string[]).includes(type);
}

export function makeNodeId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `n_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function makeWebhookToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function createNode(
  type: NodeType,
  position: NodePosition,
  overrides?: Partial<WorkflowNode> & { config?: Record<string, unknown> },
): WorkflowNode {
  const definition = NODE_DEFINITIONS[type];
  const config = structuredClone(definition.defaultConfig);
  if (type === "webhookTrigger") {
    config.token = makeWebhookToken();
  }

  return {
    id: overrides?.id ?? makeNodeId(),
    type,
    name: overrides?.name ?? definition.label,
    position,
    config: overrides?.config ? { ...config, ...overrides.config } : config,
  };
}

export function nodeDefinition(type: NodeType): NodeDefinition {
  return NODE_DEFINITIONS[type] ?? NODE_DEFINITIONS.transform;
}

export function summarizeNode(node: WorkflowNode): string {
  const config = node.config as Record<string, unknown>;

  switch (node.type) {
    case "manualTrigger":
      return "Runs on demand";
    case "webhookTrigger": {
      const token = String(config.token ?? "");
      return token ? `POST /api/webhooks/${token.slice(0, 8)}…` : "Waiting for a token";
    }
    case "scheduleTrigger": {
      const cron = String(config.cron ?? "");
      const timezone = String(config.timezone ?? "UTC");
      return cron ? `${cron} · ${timezone}` : "No schedule";
    }
    case "httpRequest": {
      const method = String(config.method ?? "GET");
      const url = String(config.url ?? "");
      try {
        const parsed = new URL(url);
        return `${method} ${parsed.host}${parsed.pathname}`;
      } catch {
        return `${method} ${url || "No URL yet"}`;
      }
    }
    case "transform": {
      const code =
        String(config.code ?? "")
          .trim()
          .split("\n")[0] ?? "";
      return code.slice(0, 56) || "JavaScript";
    }
    case "condition": {
      const expression = String(config.expression ?? "");
      return expression.slice(0, 56) || "No expression";
    }
    case "ai": {
      const model = String(config.model ?? "");
      return model ? `Model · ${model}` : "OpenAI-compatible · simulated without a key";
    }
    case "delay":
      return `Wait ${Number(config.seconds ?? 0)}s`;
    default:
      return "Step";
  }
}
