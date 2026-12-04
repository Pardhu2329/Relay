import { describe, expect, it } from "vitest";
import { getTriggerNode, hasCycle, topologicalOrder, validateGraph } from "../lib/engine/graph";
import { createNode } from "../lib/nodes";
import { buildTemplateGraph, WORKFLOW_TEMPLATES } from "../lib/templates";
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

function linearGraph(): WorkflowGraph {
  const trigger = createNode("manualTrigger", { x: 0, y: 0 }, { name: "Start" });
  const action = createNode("transform", { x: 300, y: 0 }, { name: "Shape" });
  return {
    nodes: [trigger, action],
    edges: [edge(trigger.id, action.id)],
  };
}

describe("graph validation", () => {
  it("accepts a valid linear graph", () => {
    expect(validateGraph(linearGraph())).toEqual([]);
  });

  it("rejects a workflow without a trigger", () => {
    const graph = linearGraph();
    graph.nodes = graph.nodes.filter((node) => node.type !== "manualTrigger");
    expect(validateGraph(graph).join(" ")).toContain("exactly one trigger");
  });

  it("rejects disconnected nodes", () => {
    const graph = linearGraph();
    graph.nodes.push(createNode("transform", { x: 600, y: 0 }, { name: "Orphan" }));
    expect(validateGraph(graph).join(" ")).toContain("not connected");
  });

  it("rejects a condition edge without a branch handle", () => {
    const trigger = createNode("manualTrigger", { x: 0, y: 0 });
    const condition = createNode("condition", { x: 200, y: 0 });
    const action = createNode("transform", { x: 400, y: 0 });
    const graph: WorkflowGraph = {
      nodes: [trigger, condition, action],
      edges: [edge(trigger.id, condition.id), edge(condition.id, action.id, null)],
    };
    expect(validateGraph(graph).join(" ")).toContain("true or false");
  });

  it("rejects a cycle", () => {
    const graph = linearGraph();
    graph.nodes.push(createNode("transform", { x: 600, y: 0 }, { name: "Back" }));
    const [trigger, action, back] = graph.nodes;
    graph.edges = [edge(trigger.id, action.id), edge(action.id, back.id), edge(back.id, action.id)];
    expect(hasCycle(graph.nodes, graph.edges)).toBe(true);
    expect(validateGraph(graph).join(" ")).toContain("cycle");
  });

  it("rejects a trigger with incoming connections", () => {
    const graph = linearGraph();
    const [trigger, action] = graph.nodes;
    graph.edges.push(edge(action.id, trigger.id));
    expect(validateGraph(graph).join(" ")).toContain("trigger node cannot have incoming");
  });

  it("validates every shipped template", () => {
    for (const template of WORKFLOW_TEMPLATES) {
      const graph = buildTemplateGraph(template.id, { baseUrl: "http://localhost:3000" });
      expect(validateGraph(graph), template.id).toEqual([]);
    }
  });

  it("rejects an invalid cron expression", () => {
    const jump = buildTemplateGraph("healthCheck", { baseUrl: "http://localhost:3000" });
    const schedule = jump.nodes.find((node) => node.type === "scheduleTrigger");
    if (!schedule) throw new Error("missing schedule");
    schedule.config.cron = "not a cron";
    expect(validateGraph(jump).join(" ")).toContain("invalid cron");
  });

  it("orders the trigger before downstream nodes", () => {
    const graph = linearGraph();
    const order = topologicalOrder(graph);
    expect(order[0]?.type).toBe("manualTrigger");
    expect(order).toHaveLength(2);
    expect(getTriggerNode(graph)?.name).toBe("Start");
  });
});
