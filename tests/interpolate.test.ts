import { describe, expect, it } from "vitest";
import {
  buildTemplateContext,
  resolvePath,
  resolveTemplates,
  toStepKey,
  upstreamNodes,
} from "../lib/engine/interpolate";
import { createNode } from "../lib/nodes";
import type { WorkflowEdge, WorkflowGraph } from "../lib/types";

describe("template resolution", () => {
  it("reads nested paths and array indexes", () => {
    const context = { input: { body: { items: [{ name: "first" }] } } };
    expect(resolvePath("input.body.items.0.name", context)).toBe("first");
    expect(resolvePath("input.missing.value", context)).toBeUndefined();
  });

  it("returns raw values for whole-string templates", () => {
    const context = { input: { ok: true, count: 4, user: { id: "u1" } } };
    expect(resolveTemplates("{{ input.ok }}", context)).toBe(true);
    expect(resolveTemplates("{{ input.count }}", context)).toBe(4);
    expect(resolveTemplates("{{ input.user }}", context)).toEqual({ id: "u1" });
  });

  it("interpolates embedded templates as strings", () => {
    const context = { input: { name: "Ada" } };
    expect(resolveTemplates("Hello {{ input.name }}", context)).toBe("Hello Ada");
    expect(resolveTemplates({ label: "{{ input.name }}" }, context)).toEqual({
      label: "Ada",
    });
  });

  it("returns an empty string for missing values", () => {
    expect(resolveTemplates("Hello {{ input.missing }}", {})).toBe("Hello ");
  });

  it("creates unique step keys from node names", () => {
    const used = new Set<string>();
    expect(toStepKey("HTTP Request", used)).toBe("httpRequest");
    expect(toStepKey("HTTP Request", used)).toBe("httpRequest2");
    expect(toStepKey("1 check", used)).toBe("step1Check");
  });
});

describe("template context", () => {
  it("exposes both step names and raw node ids", () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const shape = createNode("transform", { x: 200, y: 0 }, { name: "Shape data" });
    const graph: WorkflowGraph = {
      nodes: [trigger, shape],
      edges: [
        {
          id: "e1",
          source: trigger.id,
          target: shape.id,
          sourceHandle: null,
          label: null,
        } satisfies WorkflowEdge,
      ],
    };
    const outputs = new Map<string, unknown>([[shape.id, { ok: true }]]);
    const context = buildTemplateContext({
      graph,
      triggerInput: { lead: 1 },
      currentInput: { ok: true },
      outputs,
      runId: "run_1",
    });

    expect(context.input).toEqual({ ok: true });
    expect(context.trigger).toEqual({ lead: 1 });
    expect((context.steps as Record<string, unknown>).shapeData).toEqual({ ok: true });
    expect((context.nodes as Record<string, unknown>)[shape.id]).toEqual({ ok: true });
  });

  it("finds upstream nodes through merges", () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
    const left = createNode("transform", { x: 200, y: 0 }, { name: "Left" });
    const right = createNode("transform", { x: 200, y: 200 }, { name: "Right" });
    const merge = createNode("transform", { x: 400, y: 100 }, { name: "Merge" });
    const graph: WorkflowGraph = {
      nodes: [trigger, left, right, merge],
      edges: [
        { id: "e1", source: trigger.id, target: left.id, sourceHandle: null, label: null },
        { id: "e2", source: trigger.id, target: right.id, sourceHandle: null, label: null },
        { id: "e3", source: left.id, target: merge.id, sourceHandle: null, label: null },
        { id: "e4", source: right.id, target: merge.id, sourceHandle: null, label: null },
      ],
    };
    const names = upstreamNodes(graph, merge).map((node) => node.name);
    expect(names).toContain("Left");
    expect(names).toContain("Right");
    expect(names).toContain("Start");
  });
});
