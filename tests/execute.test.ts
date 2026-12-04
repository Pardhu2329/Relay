import { describe, expect, it, vi } from "vitest";
import type { ExecuteServices } from "../lib/engine/contracts";
import { executeGraph, NodeExecutionError } from "../lib/engine/execute";
import { evaluateExpression, runCode } from "../lib/engine/sandbox";
import { createNode } from "../lib/nodes";
import type { WorkflowEdge, WorkflowGraph } from "../lib/types";

function edge(
  sourceId: string,
  targetId: string,
  sourceHandle: "true" | "false" | null = null,
): WorkflowEdge {
  return {
    id: `e_${sourceId}_${targetId}_${sourceHandle ?? "out"}`,
    source: sourceId,
    target: targetId,
    sourceHandle,
    label: sourceHandle,
  };
}

function makeServices(overrides: Partial<ExecuteServices> = {}): ExecuteServices {
  return {
    requestHttp: vi.fn(async () => ({
      status: 200,
      ok: true,
      url: "https://example.test",
      headers: { "content-type": "application/json" },
      body: { ok: true },
      durationMs: 12,
    })),
    generateAi: vi.fn(async () => ({
      text: "AI result",
      model: "test-model",
      simulated: true,
    })),
    loadCredential: vi.fn(async () => null),
    sleep: vi.fn(async () => undefined),
    runCode,
    evaluateExpression,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("executeGraph", () => {
  it("runs a linear graph and passes data between nodes", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const transform = createNode(
      "transform",
      { x: 200, y: 0 },
      {
        name: "Double",
        config: { code: "return { value: input.value * 2, label: input.label };" },
      },
    );
    const ai = createNode("ai", { x: 400, y: 0 }, { name: "Summarize" });
    const graph: WorkflowGraph = {
      nodes: [trigger, transform, ai],
      edges: [edge(trigger.id, transform.id), edge(transform.id, ai.id)],
    };

    const finished: string[] = [];
    const result = await executeGraph({
      graph,
      trigger: "manual",
      triggerInput: { value: 21, label: "answer" },
      runId: "run_1",
      userId: "user_1",
      services: makeServices(),
      callbacks: {
        onNodeFinish: (payload) => {
          finished.push(`${payload.node.name}:${payload.status}`);
        },
      },
    });

    expect(result.output).toMatchObject({ text: "AI result" });
    expect(result.executedNodeIds).toHaveLength(3);
    expect(result.skippedNodeIds).toHaveLength(0);
    expect(finished).toEqual(["Start:success", "Double:success", "Summarize:success"]);
  });

  it("takes only the true branch and marks the other path skipped", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const condition = createNode(
      "condition",
      { x: 200, y: 0 },
      {
        name: "Big?",
        config: { expression: "input.value > 10" },
      },
    );
    const yes = createNode(
      "transform",
      { x: 400, y: -100 },
      {
        name: "Yes",
        config: { code: "return { branch: 'yes', value: input.value };" },
      },
    );
    const no = createNode(
      "transform",
      { x: 400, y: 100 },
      {
        name: "No",
        config: { code: "return { branch: 'no' };" },
      },
    );
    const graph: WorkflowGraph = {
      nodes: [trigger, condition, yes, no],
      edges: [
        edge(trigger.id, condition.id),
        edge(condition.id, yes.id, "true"),
        edge(condition.id, no.id, "false"),
      ],
    };

    const result = await executeGraph({
      graph,
      trigger: "manual",
      triggerInput: { value: 42 },
      runId: "run_2",
      userId: "user_1",
      services: makeServices(),
    });

    expect(result.output).toEqual({ branch: "yes", value: 42 });
    expect(result.skippedNodeIds).toEqual([no.id]);
    expect(result.executedNodeIds).not.toContain(no.id);
  });

  it("resolves upstream steps into an HTTP URL", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const shape = createNode(
      "transform",
      { x: 200, y: 0 },
      {
        name: "Shape",
        config: { code: "return { token: input.token.toUpperCase() };" },
      },
    );
    const http = createNode(
      "httpRequest",
      { x: 400, y: 0 },
      {
        name: "Call API",
        config: { url: "https://api.test/items/{{ steps.shape.token }}", method: "GET" },
      },
    );
    const graph: WorkflowGraph = {
      nodes: [trigger, shape, http],
      edges: [edge(trigger.id, shape.id), edge(shape.id, http.id)],
    };
    const requestHttp = vi.fn(async () => ({
      status: 200,
      ok: true,
      url: "https://api.test/items/ABC",
      headers: {},
      body: { done: true },
      durationMs: 4,
    }));

    const result = await executeGraph({
      graph,
      trigger: "manual",
      triggerInput: { token: "abc" },
      runId: "run_3",
      userId: "user_1",
      services: makeServices({ requestHttp }),
    });

    expect(requestHttp).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://api.test/items/ABC" }),
    );
    expect(result.output).toMatchObject({ status: 200, body: { done: true } });
  });

  it("retries failed nodes with exponential backoff", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const http = createNode(
      "httpRequest",
      { x: 200, y: 0 },
      {
        name: "Flaky API",
        config: { url: "https://api.test/flaky", maxAttempts: 3 },
      },
    );
    const graph: WorkflowGraph = {
      nodes: [trigger, http],
      edges: [edge(trigger.id, http.id)],
    };

    let attempts = 0;
    const sleep = vi.fn(async (_ms: number) => undefined);
    const requestHttp = vi.fn(async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("network down");
      return {
        status: 200,
        ok: true,
        url: "https://api.test/flaky",
        headers: {},
        body: { recovered: true },
        durationMs: 20,
      };
    });

    const result = await executeGraph({
      graph,
      trigger: "manual",
      triggerInput: {},
      runId: "run_4",
      userId: "user_1",
      services: makeServices({ requestHttp, sleep }),
    });

    expect(attempts).toBe(3);
    expect(result.output).toMatchObject({ body: { recovered: true } });
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([200, 400]);
  });

  it("fails the run and skips downstream nodes after retries are exhausted", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const http = createNode(
      "httpRequest",
      { x: 200, y: 0 },
      {
        name: "Dead API",
        config: { url: "https://api.test/dead", maxAttempts: 2 },
      },
    );
    const after = createNode("transform", { x: 400, y: 0 }, { name: "After" });
    const graph: WorkflowGraph = {
      nodes: [trigger, http, after],
      edges: [edge(trigger.id, http.id), edge(http.id, after.id)],
    };

    let error: unknown;
    try {
      await executeGraph({
        graph,
        trigger: "manual",
        triggerInput: {},
        runId: "run_5",
        userId: "user_1",
        services: makeServices({
          requestHttp: vi.fn(async () => {
            throw new Error("connection refused");
          }),
        }),
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(NodeExecutionError);
    expect((error as NodeExecutionError).node.name).toBe("Dead API");
    expect((error as Error).message).toContain("connection refused");
  });

  it("marks HTTP 5xx responses as failures when throwOnError is on", async () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const http = createNode(
      "httpRequest",
      { x: 200, y: 0 },
      {
        name: "Broken API",
        config: { url: "https://api.test/broken", maxAttempts: 1 },
      },
    );
    const graph: WorkflowGraph = {
      nodes: [trigger, http],
      edges: [edge(trigger.id, http.id)],
    };

    await expect(
      executeGraph({
        graph,
        trigger: "manual",
        triggerInput: {},
        runId: "run_6",
        userId: "user_1",
        services: makeServices({
          requestHttp: vi.fn(async () => ({
            status: 503,
            ok: false,
            url: "https://api.test/broken",
            headers: {},
            body: { message: "upstream down" },
            durationMs: 8,
          })),
        }),
      }),
    ).rejects.toThrow(/HTTP 503/);
  });
});
