import { createNode } from "./nodes";
import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from "./types";

export const WORKFLOW_TEMPLATES = [
  {
    id: "blank",
    name: "Blank canvas",
    description: "A single manual trigger. Build the rest yourself.",
    badge: "Start here",
  },
  {
    id: "healthCheck",
    name: "API health check",
    description: "Cron → HTTP check → branch on status code → incident or healthy.",
    badge: "Scheduled",
  },
  {
    id: "supportTriage",
    name: "Support triage",
    description: "Webhook → enterprise branch → AI draft → sync to CRM.",
    badge: "Webhook + AI",
  },
  {
    id: "releaseDigest",
    name: "Release digest",
    description: "Weekday schedule → fetch data → AI summary → formatted digest.",
    badge: "AI",
  },
  {
    id: "leadRouter",
    name: "Lead router",
    description: "Manual trigger → score check → AI qualification → CRM sync.",
    badge: "Manual",
  },
] as const;

export type WorkflowTemplateId = (typeof WORKFLOW_TEMPLATES)[number]["id"];

interface BuildTemplateOptions {
  baseUrl: string;
}

function edge(source: WorkflowNode, target: WorkflowNode, branch?: "true" | "false"): WorkflowEdge {
  return {
    id: `e_${source.id}_${target.id}_${branch ?? "out"}`,
    source: source.id,
    target: target.id,
    sourceHandle: branch ?? null,
    label: branch ?? null,
  };
}

export function buildTemplateGraph(
  template: WorkflowTemplateId,
  options: BuildTemplateOptions,
): WorkflowGraph {
  const baseUrl = options.baseUrl.replace(/\/$/, "");
  const echoUrl = `${baseUrl}/api/demo/echo`;

  if (template === "healthCheck") {
    const schedule = createNode(
      "scheduleTrigger",
      { x: 20, y: 230 },
      {
        name: "Every 15 minutes",
        config: { cron: "*/15 * * * *", timezone: "UTC" },
      },
    );
    const check = createNode(
      "httpRequest",
      { x: 290, y: 230 },
      {
        name: "Check endpoint",
        config: {
          method: "GET",
          url: `${echoUrl}?fail=1`,
          headers: { Accept: "application/json" },
          timeoutMs: 8000,
          throwOnError: false,
          maxAttempts: 2,
        },
      },
    );
    const branch = createNode(
      "condition",
      { x: 560, y: 230 },
      {
        name: "Is it failing?",
        config: { expression: "input.status >= 500" },
      },
    );
    const incident = createNode(
      "transform",
      { x: 840, y: 90 },
      {
        name: "Build incident",
        config: {
          code: [
            "return {",
            "  ...input,",
            "  incident: {",
            '    severity: "warning",',
            '    source: "relay-health-check",',
            "    detectedAt: new Date().toISOString(),",
            "  },",
            "};",
          ].join("\n"),
        },
      },
    );
    const healthy = createNode(
      "transform",
      { x: 840, y: 380 },
      {
        name: "Mark healthy",
        config: {
          code: [
            "return {",
            "  ...input,",
            "  healthy: true,",
            "  checkedAt: new Date().toISOString(),",
            "};",
          ].join("\n"),
        },
      },
    );

    return {
      nodes: [schedule, check, branch, incident, healthy],
      edges: [
        edge(schedule, check),
        edge(check, branch),
        edge(branch, incident, "true"),
        edge(branch, healthy, "false"),
      ],
    };
  }

  if (template === "supportTriage") {
    const webhook = createNode(
      "webhookTrigger",
      { x: 20, y: 240 },
      {
        name: "New support message",
      },
    );
    const branch = createNode(
      "condition",
      { x: 280, y: 240 },
      {
        name: "Enterprise plan?",
        config: { expression: 'input.body.plan === "enterprise"' },
      },
    );
    const draft = createNode(
      "ai",
      { x: 540, y: 80 },
      {
        name: "Draft a reply",
        config: {
          system:
            "You are a calm, senior support engineer. Write a short, specific reply that acknowledges the issue and gives one next step.",
          prompt:
            "Customer message:\n\n{{ input.body.message }}\n\nDraft a reply in under 120 words.",
        },
      },
    );
    const tag = createNode(
      "transform",
      { x: 540, y: 400 },
      {
        name: "Tag for nurture",
        config: {
          code: [
            "return {",
            "  ...input,",
            '  tag: "nurture",',
            "  routedAt: new Date().toISOString(),",
            "};",
          ].join("\n"),
        },
      },
    );
    const crm = createNode(
      "httpRequest",
      { x: 840, y: 240 },
      {
        name: "Sync to CRM",
        config: {
          method: "POST",
          url: echoUrl,
          headers: { "Content-Type": "application/json" },
          body: '{"source":"relay","payload":{{ input }}}',
          timeoutMs: 8000,
          throwOnError: true,
          maxAttempts: 2,
        },
      },
    );

    return {
      nodes: [webhook, branch, draft, tag, crm],
      edges: [
        edge(webhook, branch),
        edge(branch, draft, "true"),
        edge(branch, tag, "false"),
        edge(draft, crm),
        edge(tag, crm),
      ],
    };
  }

  if (template === "releaseDigest") {
    const schedule = createNode(
      "scheduleTrigger",
      { x: 20, y: 230 },
      {
        name: "Weekdays at 9am",
        config: { cron: "0 9 * * 1-5", timezone: "UTC" },
      },
    );
    const fetch = createNode(
      "httpRequest",
      { x: 290, y: 230 },
      {
        name: "Fetch release data",
        config: {
          method: "GET",
          url: echoUrl,
          headers: { Accept: "application/json" },
          timeoutMs: 8000,
          throwOnError: true,
          maxAttempts: 3,
        },
      },
    );
    const summarize = createNode(
      "ai",
      { x: 560, y: 230 },
      {
        name: "Summarize release",
        config: {
          system: "You write tight, factual release notes for engineers.",
          prompt:
            "Write three concise bullets about this release payload. No preamble.\n\n{{ input }}",
        },
      },
    );
    const format = createNode(
      "transform",
      { x: 840, y: 230 },
      {
        name: "Format digest",
        config: {
          code: [
            "const text =",
            '  input && typeof input === "object" && "text" in input',
            "    ? input.text",
            "    : String(input);",
            "",
            "return {",
            '  title: "Daily release digest",',
            "  body: text,",
            "  generatedAt: new Date().toISOString(),",
            "};",
          ].join("\n"),
        },
      },
    );

    return {
      nodes: [schedule, fetch, summarize, format],
      edges: [edge(schedule, fetch), edge(fetch, summarize), edge(summarize, format)],
    };
  }

  if (template === "leadRouter") {
    const manual = createNode(
      "manualTrigger",
      { x: 20, y: 240 },
      {
        name: "Run qualification",
      },
    );
    const branch = createNode(
      "condition",
      { x: 280, y: 240 },
      {
        name: "High intent?",
        config: { expression: "input.score >= 70" },
      },
    );
    const qualify = createNode(
      "ai",
      { x: 540, y: 80 },
      {
        name: "Qualify lead",
        config: {
          system: "You are a concise sales development representative.",
          prompt: "Write a two-sentence qualification note for this lead:\n\n{{ input }}",
        },
      },
    );
    const nurture = createNode(
      "transform",
      { x: 540, y: 400 },
      {
        name: "Nurture segment",
        config: {
          code: [
            "return {",
            "  ...input,",
            '  segment: "nurture",',
            "  routedAt: new Date().toISOString(),",
            "};",
          ].join("\n"),
        },
      },
    );
    const crm = createNode(
      "httpRequest",
      { x: 840, y: 240 },
      {
        name: "Send to CRM",
        config: {
          method: "POST",
          url: echoUrl,
          headers: { "Content-Type": "application/json" },
          body: '{"source":"relay","lead":{{ input }}}',
          timeoutMs: 8000,
          throwOnError: true,
          maxAttempts: 2,
        },
      },
    );

    return {
      nodes: [manual, branch, qualify, nurture, crm],
      edges: [
        edge(manual, branch),
        edge(branch, qualify, "true"),
        edge(branch, nurture, "false"),
        edge(qualify, crm),
        edge(nurture, crm),
      ],
    };
  }

  return {
    nodes: [
      createNode(
        "manualTrigger",
        { x: 80, y: 240 },
        {
          name: "Start manually",
        },
      ),
    ],
    edges: [],
  };
}

export function templateLabel(template: WorkflowTemplateId): string {
  return WORKFLOW_TEMPLATES.find((entry) => entry.id === template)?.name ?? "Untitled workflow";
}
