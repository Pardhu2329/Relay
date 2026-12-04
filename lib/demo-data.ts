import { randomUUID } from "node:crypto";
import { and, eq, like, lt, sql } from "drizzle-orm";
import { nextCronDate } from "./cron";
import { db } from "./db";
import { nodeRuns, runEvents, runs, schedules, users, workflows } from "./db/schema";
import { topologicalOrder } from "./engine/graph";
import { createNode, isTriggerType } from "./nodes";
import { hashPassword } from "./password";
import { buildTemplateGraph, type WorkflowTemplateId } from "./templates";
import { safeJson } from "./truncate";
import type { NodeType, RunStatus, RunTrigger, WorkflowGraph, WorkflowStatus } from "./types";

export const DEMO_EMAIL = "demo@relay.dev";
export const DEMO_PASSWORD = "demo1234";

interface SampleSpec {
  template: WorkflowTemplateId;
  name: string;
  description: string;
  status: WorkflowStatus;
  runsPerDay: number;
  minRuns: number;
}

const SAMPLE_SPECS: SampleSpec[] = [
  {
    template: "healthCheck",
    name: "API health watchdog",
    description:
      "Checks a public demo endpoint every 15 minutes and routes non-2xx responses into an incident branch.",
    status: "active",
    runsPerDay: 3,
    minRuns: 16,
  },
  {
    template: "supportTriage",
    name: "Support inbox triage",
    description:
      "Webhook-driven triage for support messages. Enterprise plans get an AI draft; everyone else is tagged for nurture.",
    status: "active",
    runsPerDay: 1.1,
    minRuns: 8,
  },
  {
    template: "releaseDigest",
    name: "Release notes digest",
    description:
      "Weekday morning summary of release activity, formatted into a short digest for the team.",
    status: "active",
    runsPerDay: 0.7,
    minRuns: 6,
  },
  {
    template: "leadRouter",
    name: "Lead router",
    description:
      "Manual qualification flow for inbound leads. Run it with a score to exercise both branches.",
    status: "draft",
    runsPerDay: 0,
    minRuns: 3,
  },
];

interface CreatedWorkflow {
  id: string;
  name: string;
  status: WorkflowStatus;
  graph: WorkflowGraph;
  spec: SampleSpec;
}

interface ProvisionOptions {
  baseUrl: string;
  days?: number;
  density?: number;
}

export async function provisionSampleWorkspace(
  userId: string,
  options: ProvisionOptions,
): Promise<CreatedWorkflow[]> {
  const days = options.days ?? 14;
  const density = options.density ?? 1;
  const baseUrl = options.baseUrl.replace(/\/$/, "");
  const created: CreatedWorkflow[] = [];
  const now = new Date();

  for (const spec of SAMPLE_SPECS) {
    const id = randomUUID();
    const graph = buildTemplateGraph(spec.template, { baseUrl });
    const trigger = graph.nodes.find((node) => isTriggerType(node.type));
    const webhookToken =
      trigger?.type === "webhookTrigger" ? String(trigger.config.token ?? "") : null;

    await db.insert(workflows).values({
      id,
      userId,
      name: spec.name,
      description: spec.description,
      status: spec.status,
      graph,
      webhookToken: webhookToken || null,
      createdAt: new Date(now.getTime() - days * 86_400_000),
      updatedAt: new Date(now.getTime() - 60 * 60 * 1000),
    });

    if (trigger?.type === "scheduleTrigger") {
      const cron = String(trigger.config.cron ?? "*/15 * * * *");
      const timezone = String(trigger.config.timezone ?? "UTC");
      const next = nextCronDate(cron, timezone, now) ?? now;
      await db.insert(schedules).values({
        workflowId: id,
        cron,
        timezone,
        nextRunAt: next,
        enabled: spec.status === "active",
      });
    }

    created.push({ id, name: spec.name, status: spec.status, graph, spec });
  }

  await seedSyntheticRuns(created, { days, density });
  return created;
}

interface RunSeedOptions {
  days: number;
  density: number;
}

async function seedSyntheticRuns(
  workflowRows: CreatedWorkflow[],
  options: RunSeedOptions,
): Promise<void> {
  const { days, density } = options;
  const now = Date.now();
  const runValues: Array<typeof runs.$inferInsert> = [];
  const nodeValues: Array<typeof nodeRuns.$inferInsert> = [];
  const eventValues: Array<typeof runEvents.$inferInsert> = [];

  for (const workflow of workflowRows) {
    const rng = mulberry32(hashString(`${workflow.id}:${workflow.name}`));
    const total =
      workflow.spec.runsPerDay > 0
        ? Math.max(workflow.spec.minRuns, Math.round(workflow.spec.runsPerDay * days * density))
        : workflow.spec.minRuns;

    const triggerNode = workflow.graph.nodes.find((node) => isTriggerType(node.type));
    const trigger =
      triggerNode?.type === "webhookTrigger"
        ? "webhook"
        : triggerNode?.type === "scheduleTrigger"
          ? "schedule"
          : "manual";

    for (let index = 0; index < total; index += 1) {
      const minutesAgo =
        index === 0 ? 2 + Math.floor(rng() * 20) : 5 + Math.floor(rng() * days * 24 * 60);
      const createdAt = new Date(now - minutesAgo * 60_000);
      const startedAt = new Date(createdAt.getTime() + 300 + Math.floor(rng() * 400));
      const failed = rng() < (workflow.spec.template === "leadRouter" ? 0.04 : 0.09);

      const runInput = sampleRunInput(workflow.spec.template, workflow, createdAt, rng);
      const decisions = sampleDecisions(workflow.spec.template, workflow.graph, runInput, rng);
      const activePath = computeActivePath(workflow.graph, decisions);
      const order = topologicalOrder(workflow.graph);
      const failureCandidates = order.filter(
        (node) => activePath.has(node.id) && !isTriggerType(node.type) && node.type !== "condition",
      );
      const preferred = failureCandidates.filter(
        (node) => node.type === "httpRequest" || node.type === "ai",
      );
      const failedNode =
        failed && failureCandidates.length > 0
          ? pick(preferred.length > 0 ? preferred : failureCandidates, rng)
          : null;

      const scenario = buildScenario({
        workflow,
        runInput,
        decisions,
        activePath,
        failedNodeId: failedNode?.id ?? null,
        startedAt,
        rng,
        baseUrl: "",
      });

      const runId = randomUUID();
      const finishedAt = scenario.finishedAt;
      const durationMs = Math.max(50, finishedAt.getTime() - startedAt.getTime());

      runValues.push({
        id: runId,
        workflowId: workflow.id,
        status: scenario.status,
        trigger: trigger as RunTrigger,
        input: safeJson(runInput),
        output: scenario.status === "success" ? safeJson(scenario.output) : null,
        error: scenario.error,
        durationMs,
        startedAt,
        finishedAt,
        createdAt,
      });

      for (const node of scenario.nodes) {
        nodeValues.push({
          runId,
          nodeId: node.nodeId,
          nodeType: node.nodeType,
          nodeName: node.nodeName,
          status: node.status,
          attempt: node.attempt,
          input: node.input === undefined ? null : safeJson(node.input),
          output: node.output === undefined ? null : safeJson(node.output),
          error: node.error,
          startedAt: node.startedAt,
          finishedAt: node.finishedAt,
          durationMs: node.durationMs,
        });
      }

      eventValues.push({
        runId,
        level: "info",
        type: "run.started",
        message: `Run started for “${workflow.name}”`,
        data: safeJson({ trigger }),
        createdAt: startedAt,
      });

      for (const event of scenario.events) {
        eventValues.push({
          runId,
          level: event.level,
          type: event.type,
          message: event.message,
          data: safeJson(event.data),
          createdAt: event.createdAt,
        });
      }

      eventValues.push({
        runId,
        level: scenario.status === "failed" ? "error" : "info",
        type: scenario.status === "failed" ? "run.failed" : "run.succeeded",
        message:
          scenario.status === "failed"
            ? (scenario.error ?? "Run failed")
            : `Run completed in ${durationMs}ms`,
        data: safeJson({ durationMs }),
        createdAt: finishedAt,
      });
    }
  }

  await insertChunked(runValues, (chunk) => db.insert(runs).values(chunk));
  await insertChunked(nodeValues, (chunk) => db.insert(nodeRuns).values(chunk));
  await insertChunked(eventValues, (chunk) => db.insert(runEvents).values(chunk));

  for (const workflow of workflowRows) {
    const [row] = await db
      .select({ lastRunAt: sql<Date | string | null>`max(${runs.createdAt})` })
      .from(runs)
      .where(eq(runs.workflowId, workflow.id));
    if (row?.lastRunAt) {
      await db
        .update(workflows)
        .set({ lastRunAt: new Date(row.lastRunAt), updatedAt: new Date() })
        .where(eq(workflows.id, workflow.id));
    }
  }
}

async function insertChunked<T>(
  values: T[],
  insert: (chunk: T[]) => Promise<unknown>,
  size = 400,
): Promise<void> {
  for (let index = 0; index < values.length; index += size) {
    await insert(values.slice(index, index + size));
  }
}

interface ScenarioNode {
  nodeId: string;
  nodeType: NodeType;
  nodeName: string;
  status: "success" | "failed" | "skipped";
  attempt: number;
  input?: unknown;
  output?: unknown;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  durationMs: number | null;
}

interface ScenarioEvent {
  level: "info" | "warn" | "error";
  type: string;
  message: string;
  data: unknown;
  createdAt: Date;
}

interface Scenario {
  status: RunStatus;
  output: unknown;
  error: string | null;
  finishedAt: Date;
  nodes: ScenarioNode[];
  events: ScenarioEvent[];
}

function buildScenario(options: {
  workflow: CreatedWorkflow;
  runInput: unknown;
  decisions: Map<string, boolean>;
  activePath: Set<string>;
  failedNodeId: string | null;
  startedAt: Date;
  rng: () => number;
  baseUrl: string;
}): Scenario {
  const { workflow, runInput, decisions, activePath, failedNodeId, startedAt, rng } = options;
  const order = topologicalOrder(workflow.graph);
  const failedIndex = failedNodeId ? order.findIndex((node) => node.id === failedNodeId) : -1;

  let cursor = startedAt.getTime();
  let currentPayload: unknown = runInput;
  let finalOutput: unknown = runInput;
  const nodes: ScenarioNode[] = [];
  const events: ScenarioEvent[] = [];

  for (let index = 0; index < order.length; index += 1) {
    const node = order[index];
    const active = activePath.has(node.id);
    const afterFailure = failedNodeId !== null && index > failedIndex;

    if (!active || afterFailure) {
      nodes.push({
        nodeId: node.id,
        nodeType: node.type,
        nodeName: node.name,
        status: "skipped",
        attempt: 1,
        input: null,
        output: null,
        error: afterFailure ? "Skipped because an earlier step failed." : "Branch was not taken.",
        startedAt: null,
        finishedAt: null,
        durationMs: 0,
      });
      continue;
    }

    const duration =
      node.type === "condition"
        ? 18 + Math.floor(rng() * 50)
        : node.type === "transform"
          ? 8 + Math.floor(rng() * 40)
          : node.type === "delay"
            ? 1000
            : 60 + Math.floor(rng() * 500);
    const nodeStartedAt = new Date(cursor);
    cursor += duration + 10;
    const nodeFinishedAt = new Date(cursor);

    if (node.id === failedNodeId) {
      const error = failureMessage(node.type);
      nodes.push({
        nodeId: node.id,
        nodeType: node.type,
        nodeName: node.name,
        status: "failed",
        attempt: node.type === "httpRequest" || node.type === "ai" ? 2 : 1,
        input: safeJson(currentPayload),
        output: null,
        error,
        startedAt: nodeStartedAt,
        finishedAt: nodeFinishedAt,
        durationMs: duration,
      });
      events.push({
        level: "error",
        type: "node.failed",
        message: `${node.name} failed: ${error}`,
        data: { nodeId: node.id, attempt: 2 },
        createdAt: nodeFinishedAt,
      });

      for (let remaining = index + 1; remaining < order.length; remaining += 1) {
        const skippedNode = order[remaining];
        nodes.push({
          nodeId: skippedNode.id,
          nodeType: skippedNode.type,
          nodeName: skippedNode.name,
          status: "skipped",
          attempt: 1,
          input: null,
          output: null,
          error: "Skipped because an earlier step failed.",
          startedAt: null,
          finishedAt: null,
          durationMs: 0,
        });
      }

      return {
        status: "failed",
        output: null,
        error,
        finishedAt: new Date(cursor + 40),
        nodes,
        events,
      };
    }

    events.push({
      level: "info",
      type: "node.started",
      message: `Running ${node.name}`,
      data: { nodeId: node.id, nodeType: node.type },
      createdAt: nodeStartedAt,
    });

    const decision = decisions.get(node.id) ?? false;
    const result = sampleNodeResult({
      spec: workflow.spec.template,
      nodeType: node.type,
      nodeName: node.name,
      payload: currentPayload,
      decision,
      startedAt: nodeStartedAt,
      duration,
      rng,
      workflowName: workflow.name,
    });

    nodes.push({
      nodeId: node.id,
      nodeType: node.type,
      nodeName: node.name,
      status: "success",
      attempt: 1,
      input: safeJson(currentPayload),
      output: safeJson(result.display ?? result.output),
      error: null,
      startedAt: nodeStartedAt,
      finishedAt: nodeFinishedAt,
      durationMs: duration,
    });
    events.push({
      level: "info",
      type: "node.succeeded",
      message: `${node.name} completed in ${duration}ms`,
      data: { nodeId: node.id, durationMs: duration },
      createdAt: nodeFinishedAt,
    });

    currentPayload = result.output;
    finalOutput = result.output;
  }

  return {
    status: "success",
    output: finalOutput,
    error: null,
    finishedAt: new Date(cursor + 40),
    nodes,
    events,
  };
}

function sampleNodeResult(options: {
  spec: WorkflowTemplateId;
  nodeType: NodeType;
  nodeName: string;
  payload: unknown;
  decision: boolean;
  startedAt: Date;
  duration: number;
  rng: () => number;
  workflowName: string;
}): { output: unknown; display?: unknown } {
  const { spec, nodeType, nodeName, payload, decision, startedAt, duration } = options;

  if (
    nodeType === "manualTrigger" ||
    nodeType === "webhookTrigger" ||
    nodeType === "scheduleTrigger"
  ) {
    return { output: payload };
  }

  if (nodeType === "condition") {
    return {
      output: payload,
      display: {
        passed: decision,
        branch: decision ? "true" : "false",
        expression: "input passed to condition",
      },
    };
  }

  if (nodeType === "delay") {
    return { output: payload, display: { waitedMs: duration } };
  }

  if (nodeType === "transform") {
    if (spec === "healthCheck") {
      if (nodeName.toLowerCase().includes("healthy")) {
        return {
          output: {
            healthy: true,
            status: 200,
            checkedAt: new Date(startedAt.getTime() + duration).toISOString(),
          },
        };
      }
      return {
        output: {
          status: 500,
          incident: {
            severity: "warning",
            source: "relay-health-check",
            detectedAt: new Date(startedAt.getTime() + duration).toISOString(),
          },
        },
      };
    }
    if (spec === "releaseDigest") {
      return {
        output: {
          title: "Daily release digest",
          body: "• Scheduler retries now back off exponentially.\n• Node logs stream over SSE.\n• Credentials are encrypted with AES-256-GCM.",
          generatedAt: new Date(startedAt.getTime() + duration).toISOString(),
        },
      };
    }
    if (spec === "supportTriage") {
      return {
        output: {
          ...(isRecord(payload) ? payload : {}),
          tag: "nurture",
          routedAt: new Date(startedAt.getTime() + duration).toISOString(),
        },
      };
    }
    return {
      output: {
        ...(isRecord(payload) ? payload : {}),
        segment: "nurture",
        routedAt: new Date(startedAt.getTime() + duration).toISOString(),
      },
    };
  }

  if (nodeType === "ai") {
    const text =
      spec === "supportTriage"
        ? "Hi — thanks for flagging this. I reproduced the SSO redirect loop and escalated it to the identity team. Next step: I’ll send a fix ETA within the hour."
        : spec === "releaseDigest"
          ? "• Retry backoff is now exponential and capped at 2s.\n• Live run logs stream over SSE.\n• Credential values are encrypted at rest."
          : "Strong fit: the lead has a clear problem, a budget owner, and a near-term timeline. Recommend routing to the enterprise queue.";
    return {
      output: {
        text,
        model: "simulated",
        simulated: true,
      },
    };
  }

  if (nodeType === "httpRequest") {
    const isCheck = nodeName.toLowerCase().includes("check");
    const healthy = !decision;
    const status = isCheck ? (healthy ? 200 : 503) : 200;
    return {
      output: {
        status,
        ok: status < 400,
        url: "https://relay.local/api/demo/echo",
        headers: { "content-type": "application/json" },
        body: {
          ok: status < 400,
          requestId: `demo_${Math.floor(options.rng() * 1_000_000).toString(36)}`,
          receivedAt: new Date(startedAt.getTime() + duration).toISOString(),
          payload: isCheck ? undefined : safeJson(payload, { maxString: 600 }),
          ...(isCheck && !healthy ? { error: "synthetic outage" } : {}),
        },
        durationMs: duration,
      },
    };
  }

  return { output: payload };
}

function failureMessage(type: NodeType): string {
  if (type === "httpRequest") {
    return "HTTP 503 from /api/demo/echo — synthetic outage";
  }
  if (type === "ai") {
    return "AI request failed with 429: rate limit exceeded (synthetic)";
  }
  if (type === "condition") {
    return "Condition failed: expression threw on the provided input";
  }
  if (type === "transform") {
    return "Code failed: input.payload is not iterable";
  }
  return "Step failed unexpectedly";
}

function sampleRunInput(
  spec: WorkflowTemplateId,
  workflow: CreatedWorkflow,
  createdAt: Date,
  rng: () => number,
): unknown {
  if (spec === "healthCheck" || spec === "releaseDigest") {
    return {
      scheduledAt: createdAt.toISOString(),
      cron: spec === "healthCheck" ? "*/15 * * * *" : "0 9 * * 1-5",
      timezone: "UTC",
      workflow: { id: workflow.id, name: workflow.name },
    };
  }

  if (spec === "supportTriage") {
    const plan = rng() < 0.42 ? "enterprise" : "pro";
    return {
      body: {
        message:
          "We just started onboarding and the SSO login keeps redirecting back to the sign-in page.",
        plan,
        priority: plan === "enterprise" ? "high" : "normal",
        customer: "Acme Co",
      },
      headers: { "content-type": "application/json", "user-agent": "support-demo/1.0" },
      query: {},
    };
  }

  const highIntent = rng() < 0.6;
  return {
    score: highIntent ? 74 + Math.floor(rng() * 24) : 35 + Math.floor(rng() * 30),
    name: highIntent ? "Ada Lovelace" : "Sam Rivera",
    company: highIntent ? "Analytical Engines" : "Small Studio",
    plan: highIntent ? "enterprise" : "self-serve",
  };
}

function sampleDecisions(
  spec: WorkflowTemplateId,
  graph: WorkflowGraph,
  runInput: unknown,
  rng: () => number,
): Map<string, boolean> {
  const decisions = new Map<string, boolean>();
  const condition = graph.nodes.find((node) => node.type === "condition");
  if (!condition) return decisions;

  if (spec === "healthCheck") {
    decisions.set(condition.id, rng() < 0.32);
  }
  if (spec === "supportTriage") {
    const plan =
      isRecord(runInput) && isRecord(runInput.body) ? String(runInput.body.plan ?? "") : "";
    decisions.set(condition.id, plan === "enterprise");
  }
  if (spec === "leadRouter") {
    const score = isRecord(runInput) ? Number(runInput.score ?? 0) : 0;
    decisions.set(condition.id, score >= 70);
  }
  return decisions;
}

function computeActivePath(graph: WorkflowGraph, decisions: Map<string, boolean>): Set<string> {
  const trigger = graph.nodes.find((node) => isTriggerType(node.type));
  const active = new Set<string>();
  if (!trigger) return active;

  const queue = [trigger.id];
  active.add(trigger.id);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));

  while (queue.length > 0) {
    const id = queue.shift();
    if (!id) continue;
    const node = byId.get(id);
    if (!node) continue;
    const branch = decisions.get(id) ? "true" : "false";

    for (const edge of graph.edges) {
      if (edge.source !== id) continue;
      if (node.type === "condition" && edge.sourceHandle !== branch) continue;
      if (!active.has(edge.target)) {
        active.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return active;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pick<T>(values: T[], rng: () => number): T {
  return values[Math.floor(rng() * values.length)] ?? values[0];
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function createGuestUser(baseUrl: string): Promise<{ userId: string; email: string }> {
  await db
    .delete(users)
    .where(
      and(
        like(users.email, "guest-%@relay.local"),
        lt(users.createdAt, new Date(Date.now() - 7 * 86_400_000)),
      ),
    );

  const email = `guest-${randomUUID().slice(0, 8)}@relay.local`;
  const passwordHash = await hashPassword(randomUUID());
  const [user] = await db
    .insert(users)
    .values({
      name: "Guest operator",
      email,
      passwordHash,
    })
    .returning({ id: users.id });

  if (!user) throw new Error("Could not create the guest account.");
  await provisionSampleWorkspace(user.id, { baseUrl, days: 10, density: 0.7 });
  return { userId: user.id, email };
}

export async function seedDemoAccount(baseUrl: string): Promise<{ userId: string }> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, DEMO_EMAIL))
    .limit(1);

  if (existing[0]) {
    await db.delete(users).where(eq(users.id, existing[0].id));
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const [user] = await db
    .insert(users)
    .values({
      name: "Demo Operator",
      email: DEMO_EMAIL,
      passwordHash,
    })
    .returning({ id: users.id });

  if (!user) throw new Error("Could not create the demo account.");
  await provisionSampleWorkspace(user.id, { baseUrl, days: 14, density: 1 });
  return { userId: user.id };
}

export async function createStarterWorkflow(userId: string): Promise<string> {
  const trigger = createNode("manualTrigger", { x: 140, y: 220 }, { name: "Start manually" });
  const transform = createNode(
    "transform",
    { x: 440, y: 220 },
    {
      name: "Say hello",
      config: {
        code: 'return {\n  message: "Relay is running",\n  received: input,\n  at: new Date().toISOString(),\n};',
      },
    },
  );
  const id = randomUUID();

  await db.insert(workflows).values({
    id,
    userId,
    name: "Hello, Relay",
    description: "A one-step starter workflow. Run it to see a live execution trail.",
    status: "draft",
    graph: {
      nodes: [trigger, transform],
      edges: [
        {
          id: `e_${trigger.id}_${transform.id}`,
          source: trigger.id,
          target: transform.id,
          sourceHandle: null,
          label: null,
        },
      ],
    },
  });

  return id;
}
