"use client";

import "@xyflow/react/dist/style.css";

import {
  addEdge,
  Background,
  BackgroundVariant,
  type Connection,
  Controls,
  type Edge,
  type EdgeChangeset,
  MarkerType,
  MiniMap,
  type NodeChangeset,
  type NodeTypes,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  AlertTriangle,
  ArrowLeft,
  Braces,
  CheckCircle2,
  Loader2,
  PanelLeft,
  PanelRight,
  Play,
  Power,
  Save,
  Settings2,
  Terminal,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/logo";
import { WorkflowStatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { validateGraph } from "@/lib/engine/graph";
import { createNode, isTriggerType } from "@/lib/nodes";
import type {
  NodeRunStatus,
  NodeType,
  RunStatus,
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
  WorkflowStatus,
} from "@/lib/types";
import { NODE_TYPES } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BuilderSettings } from "./builder-settings";
import { RelayNode } from "./flow-node";
import { NodeConfig } from "./node-config";
import { NodePalette } from "./node-palette";
import { RunConsole } from "./run-console";
import type {
  BuilderCredential,
  BuilderRun,
  BuilderRunEvent,
  BuilderWorkflow,
  RelayFlowNode,
} from "./types";

const nodeTypes = { relay: RelayNode } as NodeTypes;

const markerColor = "#3c454b";

function edgeFromGraph(edge: WorkflowEdge): Edge {
  const isTrue = edge.sourceHandle === "true";
  const isFalse = edge.sourceHandle === "false";
  const color = isTrue
    ? "rgba(126,226,168,0.55)"
    : isFalse
      ? "rgba(255,122,122,0.45)"
      : markerColor;

  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? undefined,
    type: "smoothstep",
    label: isTrue ? "true" : isFalse ? "false" : undefined,
    labelStyle: {
      fill: isTrue ? "#7ee2a8" : isFalse ? "#ff7a7a" : "#646d67",
      fontSize: 9,
      fontFamily: "var(--font-geist-mono)",
    },
    labelBgStyle: { fill: "#0a0c0e" },
    labelBgPadding: [4, 2],
    style: { stroke: color, strokeWidth: 1.5 },
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color },
  };
}

function flowNodesFromGraph(graph: WorkflowGraph, latestRun: BuilderRun | null): RelayFlowNode[] {
  const statuses = new Map(latestRun?.nodeRuns.map((node) => [node.nodeId, node.status]));
  return graph.nodes.map((node) => ({
    id: node.id,
    type: "relay",
    position: node.position,
    data: {
      node,
      runStatus: statuses.get(node.id),
    },
  }));
}

function graphFromFlow(nodes: RelayFlowNode[], edges: Edge[]): WorkflowGraph {
  return {
    nodes: nodes.map((node) => ({
      ...node.data.node,
      id: node.id,
      position: {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
      },
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle:
        edge.sourceHandle === "true" || edge.sourceHandle === "false" ? edge.sourceHandle : null,
      label: edge.sourceHandle === "true" ? "true" : edge.sourceHandle === "false" ? "false" : null,
    })),
  };
}

function createFlowEdge(connection: Connection, sourceHandle: "true" | "false" | null): Edge {
  const isTrue = sourceHandle === "true";
  const isFalse = sourceHandle === "false";
  const color = isTrue
    ? "rgba(126,226,168,0.55)"
    : isFalse
      ? "rgba(255,122,122,0.45)"
      : markerColor;

  return {
    id: `e_${crypto.randomUUID()}`,
    source: connection.source,
    target: connection.target,
    sourceHandle: sourceHandle ?? undefined,
    type: "smoothstep",
    label: sourceHandle ?? undefined,
    labelStyle: {
      fill: isTrue ? "#7ee2a8" : isFalse ? "#ff7a7a" : "#646d67",
      fontSize: 9,
      fontFamily: "var(--font-geist-mono)",
    },
    labelBgStyle: { fill: "#0a0c0e" },
    labelBgPadding: [4, 2],
    style: { stroke: color, strokeWidth: 1.5 },
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color },
  };
}

async function fetchRunDetail(runId: string): Promise<BuilderRun | null> {
  const response = await fetch(`/api/runs/${runId}`);
  if (!response.ok) return null;
  const payload = await response.json();
  return {
    id: payload.run.id,
    status: payload.run.status,
    trigger: payload.run.trigger,
    durationMs: payload.run.durationMs,
    error: payload.run.error,
    createdAt: payload.run.createdAt,
    output: payload.run.output,
    nodeRuns: payload.nodeRuns.map(
      (node: {
        nodeId: string;
        nodeName: string;
        nodeType: NodeType;
        status: NodeRunStatus;
        attempt: number;
        durationMs: number | null;
        error: string | null;
      }) => ({
        nodeId: node.nodeId,
        nodeName: node.nodeName,
        nodeType: node.nodeType,
        status: node.status,
        attempt: node.attempt,
        durationMs: node.durationMs,
        error: node.error,
      }),
    ),
    events: payload.events.map(
      (event: {
        id: number;
        level: BuilderRunEvent["level"];
        type: string;
        message: string;
        data: unknown;
        createdAt: string;
      }) => ({
        id: event.id,
        level: event.level,
        type: event.type,
        message: event.message,
        data: event.data,
        createdAt: event.createdAt,
      }),
    ),
  };
}

function BuilderInner({
  workflow,
  credentials,
  latestRun,
  aiConfigured,
}: {
  workflow: BuilderWorkflow;
  credentials: BuilderCredential[];
  latestRun: BuilderRun | null;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const canvasRef = useRef<HTMLDivElement>(null);
  const esRef = useRef<EventSource | null>(null);
  const saveRef = useRef<() => Promise<boolean>>(async () => false);
  const finalizingRef = useRef(false);
  const finalizedRunsRef = useRef(new Set<string>());
  const finalizeRef = useRef<(runId: string, expected?: RunStatus) => Promise<void>>(
    async () => undefined,
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<RelayFlowNode>(
    flowNodesFromGraph(workflow.graph, latestRun),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(workflow.graph.edges.map(edgeFromGraph));
  const [name, setName] = useState(workflow.name);
  const [description, setDescription] = useState(workflow.description);
  const [status, setStatus] = useState<WorkflowStatus>(workflow.status);
  const [updatedAt, setUpdatedAt] = useState(workflow.updatedAt);
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [activeRun, setActiveRun] = useState<BuilderRun | null>(latestRun);
  const [testInput, setTestInput] = useState("{}");
  const [testDraft, setTestDraft] = useState("{}");
  const [testError, setTestError] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [deleteNodeId, setDeleteNodeId] = useState<string | null>(null);
  const [deleteWorkflowOpen, setDeleteWorkflowOpen] = useState(false);
  const [deletingWorkflow, setDeletingWorkflow] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"palette" | "config" | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const fitTimerRef = useRef<number | null>(null);

  const reactFlow = useReactFlow();

  const fitCanvas = useCallback(() => {
    if (fitTimerRef.current) window.clearTimeout(fitTimerRef.current);
    fitTimerRef.current = window.setTimeout(() => {
      void reactFlow.fitView({ padding: "5%", maxZoom: 0.98 });
    }, 120);
  }, [reactFlow]);

  useEffect(() => {
    return () => {
      if (fitTimerRef.current) window.clearTimeout(fitTimerRef.current);
    };
  }, []);

  const graph = useMemo(() => graphFromFlow(nodes, edges), [nodes, edges]);
  const validationErrors = useMemo(() => validateGraph(graph), [graph]);
  const selectedNode = nodes.find((node) => node.id === selectedId)?.data.node ?? null;
  const deleteTarget = nodes.find((node) => node.id === deleteNodeId)?.data.node ?? null;
  const hasTrigger = nodes.some((node) => isTriggerType(node.data.node.type));

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<RelayFlowNode>) => {
      onNodesChange(changes);
      if (
        changes
          .toArray()
          .some((change) => ["position", "remove", "add", "replace"].includes(change.type))
      ) {
        setDirty(true);
      }
    },
    [onNodesChange],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      onEdgesChange(changes);
      if (changes.toArray().some((change) => ["remove", "add", "replace"].includes(change.type))) {
        setDirty(true);
      }
    },
    [onEdgesChange],
  );

  function updateNode(nextNode: WorkflowNode) {
    setNodes((current) =>
      current.map((node) =>
        node.id === nextNode.id ? { ...node, data: { ...node.data, node: nextNode } } : node,
      ),
    );
    setDirty(true);
  }

  function updateRunStatus(nodeId: string, runStatus: NodeRunStatus) {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, runStatus } } : node,
      ),
    );
  }

  function applyRunStatuses(run: BuilderRun) {
    const statuses = new Map(run.nodeRuns.map((node) => [node.nodeId, node.status]));
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: {
          ...node.data,
          runStatus: statuses.get(node.id) ?? "skipped",
        },
      })),
    );
  }

  function addNodeAt(type: NodeType, position: { x: number; y: number }) {
    if (nodes.length >= 80) {
      toast.error("This workspace has reached the 80-node limit.");
      return;
    }
    if (isTriggerType(type) && hasTrigger) {
      toast.error("A workflow can only have one trigger.");
      return;
    }
    const node = createNode(type, position);
    setNodes((current) => [
      ...current,
      {
        id: node.id,
        type: "relay",
        position,
        data: { node },
      },
    ]);
    setSelectedId(node.id);
    setDirty(true);
    setMobilePanel(null);
  }

  function addNode(type: NodeType) {
    const selected = nodes.find((node) => node.id === selectedId);
    let position = { x: 140, y: 220 };
    if (selected) {
      position = {
        x: selected.position.x + 300,
        y: selected.position.y + (isTriggerType(type) ? 0 : 20),
      };
    } else {
      const rect = canvasRef.current?.getBoundingClientRect();
      position = reactFlow.screenToFlowPosition({
        x: (rect?.left ?? 300) + (rect?.width ?? 600) / 2 - 100,
        y: (rect?.top ?? 200) + (rect?.height ?? 400) / 2 - 60,
      });
    }
    addNodeAt(type, position);
  }

  const wouldCreateCycle = useCallback(
    (source: string, target: string): boolean => {
      const stack = [target];
      const seen = new Set<string>();
      while (stack.length > 0) {
        const current = stack.pop();
        if (!current || seen.has(current)) continue;
        if (current === source) return true;
        seen.add(current);
        for (const edge of edges) {
          if (edge.source === current) stack.push(edge.target);
        }
      }
      return false;
    },
    [edges],
  );

  const isValidConnection = useCallback(
    (connection: Edge | Connection) => {
      if (!connection.source || !connection.target) return false;
      if (connection.source === connection.target) return false;

      const sourceNode = nodes.find((node) => node.id === connection.source);
      const targetNode = nodes.find((node) => node.id === connection.target);
      if (!sourceNode || !targetNode) return false;
      if (isTriggerType(targetNode.data.node.type)) return false;

      if (
        sourceNode.data.node.type === "condition" &&
        connection.sourceHandle !== "true" &&
        connection.sourceHandle !== "false"
      ) {
        return false;
      }

      if (
        edges.some(
          (edge) =>
            edge.source === connection.source &&
            edge.target === connection.target &&
            (edge.sourceHandle ?? null) === (connection.sourceHandle ?? null),
        )
      ) {
        return false;
      }

      return !wouldCreateCycle(connection.source, connection.target);
    },
    [nodes, edges, wouldCreateCycle],
  );

  function onConnect(connection: Connection) {
    if (!isValidConnection(connection)) {
      toast.error("That connection would create an invalid graph.");
      return;
    }
    const sourceNode = nodes.find((node) => node.id === connection.source);
    const branch =
      sourceNode?.data.node.type === "condition" &&
      (connection.sourceHandle === "true" || connection.sourceHandle === "false")
        ? connection.sourceHandle
        : null;

    setEdges((current) => addEdge(createFlowEdge(connection, branch), current));
    setDirty(true);
  }

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/relay-node") as NodeType;
    if (!NODE_TYPES.includes(type)) return;
    const position = reactFlow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    addNodeAt(type, position);
  }

  async function save(options: { quiet?: boolean } = {}): Promise<boolean> {
    const currentGraph = graphFromFlow(nodes, edges);
    const errors = validateGraph(currentGraph);
    if (errors.length > 0) {
      setIssuesOpen(true);
      toast.error("Fix the graph before saving.");
      return false;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/workflows/${workflow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          status,
          graph: currentGraph,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save the workflow.");
      }

      const savedWorkflow = payload.workflow as WorkflowGraph & {
        name: string;
        description: string;
        status: WorkflowStatus;
        updatedAt: string;
        graph: WorkflowGraph;
      };

      setNodes((current) =>
        current.map((node) => {
          const serverNode = savedWorkflow.graph.nodes.find((entry) => entry.id === node.id);
          if (!serverNode) return node;
          return {
            ...node,
            data: {
              ...node.data,
              node: { ...node.data.node, config: serverNode.config },
            },
          };
        }),
      );
      setName(savedWorkflow.name);
      setDescription(savedWorkflow.description);
      setStatus(savedWorkflow.status);
      setUpdatedAt(savedWorkflow.updatedAt);
      setDirty(false);
      if (!options.quiet) toast.success("Workflow saved");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the workflow.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  saveRef.current = save;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveRef.current();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  useEffect(() => {
    return () => {
      esRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timeout = window.setTimeout(() => {
      toast.info("This run is taking longer than expected", {
        description: "Open the run details to keep watching it.",
      });
      setRunning(false);
    }, 120_000);
    return () => window.clearTimeout(timeout);
  }, [running]);

  async function finalizeRun(runId: string, expected?: RunStatus) {
    if (finalizingRef.current || finalizedRunsRef.current.has(runId)) return;
    finalizingRef.current = true;
    finalizedRunsRef.current.add(runId);
    esRef.current?.close();
    esRef.current = null;

    try {
      let detail: BuilderRun | null = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        detail = await fetchRunDetail(runId);
        if (detail && (detail.status === "success" || detail.status === "failed")) break;
        await new Promise((resolve) => window.setTimeout(resolve, 300));
      }

      if (detail) {
        setActiveRun(detail);
        applyRunStatuses(detail);
      }
      setRunning(false);

      const finalStatus = detail?.status ?? expected;
      if (finalStatus === "success") {
        toast.success("Run completed", {
          description: "Open the console output or full trail.",
        });
      } else if (finalStatus === "failed") {
        toast.error("Run failed", {
          description: "The failed node and error are in the console.",
        });
      }
    } finally {
      finalizingRef.current = false;
    }
  }

  finalizeRef.current = finalizeRun;

  // biome-ignore lint/correctness/useExhaustiveDependencies: interval keyed by run id; the activeRun object mutates on every event
  useEffect(() => {
    if (!running || !activeRun || activeRun.id === "pending") return;
    const runId = activeRun.id;
    let cancelled = false;

    const interval = window.setInterval(async () => {
      if (cancelled) return;
      const detail = await fetchRunDetail(runId);
      if (!detail || cancelled) return;
      if (detail.status !== "running" && detail.status !== "queued") {
        void finalizeRef.current(runId, detail.status);
      }
    }, 4000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [running, activeRun?.id]);

  function subscribe(runId: string) {
    esRef.current?.close();
    const source = new EventSource(`/api/runs/${runId}/events`);
    esRef.current = source;

    source.addEventListener("log", (message) => {
      try {
        const event = JSON.parse((message as MessageEvent).data) as BuilderRunEvent;
        setActiveRun((current) =>
          current
            ? {
                ...current,
                ...(event.type === "run.succeeded"
                  ? { status: "success" as const }
                  : event.type === "run.failed"
                    ? { status: "failed" as const }
                    : {}),
                events: [...current.events, event].slice(-300),
              }
            : current,
        );

        const data = event.data as { nodeId?: string } | undefined;
        if (data?.nodeId) {
          if (event.type === "node.started") updateRunStatus(data.nodeId, "running");
          if (event.type === "node.succeeded") updateRunStatus(data.nodeId, "success");
          if (event.type === "node.failed") updateRunStatus(data.nodeId, "failed");
        }

        if (event.type === "run.succeeded" || event.type === "run.failed") {
          void finalizeRun(runId, event.type === "run.succeeded" ? "success" : "failed");
        }
      } catch {
        // Ignore malformed frames; the fallback poll still updates state.
      }
    });

    source.addEventListener("done", () => {
      source.close();
      void finalizeRun(runId);
    });

    source.onerror = () => {
      // EventSource reconnects automatically; the 4s poll covers dropped streams.
    };
  }

  async function run() {
    if (running) return;
    let input: unknown = {};
    try {
      input = testInput.trim() ? JSON.parse(testInput) : {};
    } catch {
      toast.error("The manual test payload is not valid JSON.");
      return;
    }

    const saved = await save({ quiet: true });
    if (!saved) return;

    setRunning(true);
    setConsoleOpen(true);
    finalizingRef.current = false;
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: { ...node.data, runStatus: undefined },
      })),
    );
    setActiveRun({
      id: "pending",
      status: "queued",
      trigger: "manual",
      durationMs: null,
      error: null,
      createdAt: new Date().toISOString(),
      output: null,
      events: [],
      nodeRuns: [],
    });

    try {
      const response = await fetch(`/api/workflows/${workflow.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not start the run.");
      }

      const runId = payload.runId as string;
      setActiveRun({
        id: runId,
        status: "queued",
        trigger: "manual",
        durationMs: null,
        error: null,
        createdAt: new Date().toISOString(),
        output: null,
        events: [],
        nodeRuns: [],
      });
      toast.success("Run queued");
      subscribe(runId);
    } catch (error) {
      setRunning(false);
      setActiveRun(null);
      toast.error(error instanceof Error ? error.message : "Could not start the run.");
    }
  }

  async function toggleStatus() {
    if (dirty) {
      const saved = await save({ quiet: true });
      if (!saved) return;
    }
    const next = status === "active" ? "paused" : "active";
    try {
      const response = await fetch(`/api/workflows/${workflow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not update the workflow.");
      setStatus(next);
      toast.success(next === "active" ? "Workflow activated" : "Workflow paused", {
        description:
          next === "active"
            ? "Webhook and schedule triggers are now live."
            : "Triggers will not fire until you reactivate it.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the workflow.");
    }
  }

  async function deleteWorkflow() {
    setDeletingWorkflow(true);
    try {
      const response = await fetch(`/api/workflows/${workflow.id}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not delete the workflow.");
      toast.success("Workflow deleted");
      router.push("/workflows");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the workflow.");
      setDeletingWorkflow(false);
    }
  }

  function confirmDeleteNode() {
    if (!deleteNodeId) return;
    setNodes((current) => current.filter((node) => node.id !== deleteNodeId));
    setEdges((current) =>
      current.filter((edge) => edge.source !== deleteNodeId && edge.target !== deleteNodeId),
    );
    if (selectedId === deleteNodeId) setSelectedId(null);
    setDeleteNodeId(null);
    setDirty(true);
  }

  function openTestInput() {
    setTestDraft(testInput);
    setTestError(null);
    setTestOpen(true);
  }

  function saveTestInput() {
    try {
      const parsed = testDraft.trim() ? JSON.parse(testDraft) : {};
      setTestInput(JSON.stringify(parsed, null, 2));
      setTestOpen(false);
      setTestError(null);
    } catch {
      setTestError("That is not valid JSON.");
    }
  }

  const configPanel = selectedNode ? (
    <NodeConfig
      node={selectedNode}
      graph={graph}
      credentials={credentials}
      aiConfigured={aiConfigured}
      onChange={updateNode}
      onDelete={() => setDeleteNodeId(selectedNode.id)}
      onClose={() => {
        setSelectedId(null);
        setMobilePanel(null);
      }}
      onOpenTestInput={openTestInput}
    />
  ) : (
    <BuilderSettings
      description={description}
      status={status}
      graph={graph}
      updatedAt={updatedAt}
      validationErrors={validationErrors}
      onDescriptionChange={(value) => {
        setDescription(value);
        setDirty(true);
      }}
      onTestInput={openTestInput}
      onDelete={() => setDeleteWorkflowOpen(true)}
    />
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-panel">
      <div className="flex min-h-14 flex-nowrap items-center gap-2 border-b border-line bg-panel/90 px-2.5 py-2">
        <div className="hidden sm:block">
          <Logo size="sm" href="/dashboard" />
        </div>
        <Link
          href="/workflows"
          className={buttonVariants({
            variant: "ghost",
            size: "icon",
            className: "size-8 shrink-0",
          })}
          aria-label="Back to workflows"
          title="Back to workflows"
        >
          <ArrowLeft className="size-4" />
        </Link>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setDirty(true);
            }}
            aria-label="Workflow name"
            className="min-w-0 max-w-[320px] flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[13px] font-medium text-ink outline-none transition hover:border-line focus:border-line-strong focus:bg-black/20"
            maxLength={80}
          />
          <div className="hidden items-center gap-1.5 md:flex">
            <WorkflowStatusBadge status={status} />
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-faint hover:text-ink"
              onClick={toggleStatus}
              title={status === "active" ? "Pause workflow" : "Activate workflow"}
              aria-label={status === "active" ? "Pause workflow" : "Activate workflow"}
            >
              <Power className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="hidden items-center gap-1.5 lg:flex">
          {dirty ? (
            <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-amber">
              <span className="size-1.5 rounded-full bg-amber" /> unsaved
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
              <CheckCircle2 className="size-3 text-success" /> saved
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {validationErrors.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1 px-2 text-[10px] text-amber"
              onClick={() => setIssuesOpen(true)}
              title="Validation issues"
            >
              <AlertTriangle className="size-3.5" />
              <span className="hidden sm:inline">{validationErrors.length}</span>
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="hidden h-8 gap-1.5 px-2 text-[10.5px] sm:inline-flex"
            onClick={openTestInput}
            title="Edit test payload"
          >
            <Braces className="size-3.5" />
            <span className="hidden xl:inline">Test input</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-[10.5px]"
            onClick={() => {
              setConsoleOpen(true);
            }}
          >
            <Terminal className="size-3.5" />
            <span className="hidden xl:inline">Console</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden size-8 text-faint hover:text-ink lg:inline-flex"
            onClick={() => {
              setPanelOpen((open) => {
                const next = !open;
                window.setTimeout(fitCanvas, 80);
                return next;
              });
            }}
            title={panelOpen ? "Hide settings panel" : "Show settings panel"}
            aria-label={panelOpen ? "Hide settings panel" : "Show settings panel"}
            aria-pressed={panelOpen}
          >
            <PanelRight className="size-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-[10.5px]"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            <span className="hidden sm:inline">{saving ? "Saving" : "Save"}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="h-8 gap-1.5 px-3 text-[10.5px]"
            onClick={run}
            disabled={running || saving}
          >
            {running ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5" />
            )}
            {running ? "Running" : "Run"}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <NodePalette
          hasTrigger={hasTrigger}
          onAdd={addNode}
          className="hidden w-[210px] shrink-0 border-r border-line lg:flex"
        />

        <section
          ref={canvasRef}
          aria-label="Workflow canvas"
          className="relative min-h-0 min-w-0 flex-1"
          onDrop={onDrop}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onNodeClick={(_event, node) => {
              setSelectedId(node.id);
              if (!panelOpen) {
                setPanelOpen(true);
                window.setTimeout(fitCanvas, 80);
              }
              setMobilePanel("config");
            }}
            onPaneClick={() => {
              setSelectedId(null);
              setMobilePanel(null);
            }}
            onInit={() => fitCanvas()}
            fitView
            fitViewOptions={{ padding: "5%", maxZoom: 0.98 }}
            minZoom={0.25}
            maxZoom={1.4}
            snapToGrid
            snapGrid={[16, 16]}
            deleteKeyCode={["Backspace", "Delete"]}
            className="bg-canvas"
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#20262a" />
            <Controls showInteractive={false} style={{ bottom: consoleOpen ? 302 : 16 }} />
            {!consoleOpen ? (
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) => {
                  const type = (node.data as { node?: WorkflowNode })?.node?.type;
                  if (!type) return "#2a3034";
                  if (type === "ai") return "#7c6b9c";
                  if (type === "condition") return "#9c5b74";
                  return "#394247";
                }}
                maskColor="rgba(7,8,9,0.72)"
                style={{
                  bottom: 30,
                  width: 132,
                  height: 88,
                  background: "#0d0f11",
                }}
              />
            ) : null}
          </ReactFlow>

          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-line bg-panel/90 px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint backdrop-blur">
              {nodes.length} nodes · {edges.length} connections
            </span>
            {dirty ? (
              <span className="rounded-md border border-amber/20 bg-amber/[0.07] px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-amber backdrop-blur">
                unsaved
              </span>
            ) : null}
          </div>

          <div className="absolute left-3 top-11 flex gap-1.5 lg:hidden">
            <Button
              variant="secondary"
              size="sm"
              className="h-7 px-2 text-[10px]"
              onClick={() => setMobilePanel("palette")}
            >
              <PanelLeft className="size-3" /> Nodes
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-7 px-2 text-[10px]"
              onClick={() => setMobilePanel("config")}
            >
              <Settings2 className="size-3" /> Settings
            </Button>
          </div>

          {nodes.length <= 1 ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="max-w-xs rounded-xl border border-dashed border-line bg-panel/80 px-5 py-4 text-center backdrop-blur">
                <p className="text-[12px] font-medium text-ink">Build your first step</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
                  Add a node from the palette, then drag from its left handle into the trigger.
                </p>
              </div>
            </div>
          ) : null}

          <RunConsole
            open={consoleOpen}
            run={activeRun}
            nodes={nodes}
            running={running}
            onClose={() => setConsoleOpen(false)}
            onOpenTestInput={openTestInput}
          />
        </section>

        {panelOpen ? (
          <div className="hidden w-[330px] shrink-0 border-l border-line lg:block">
            {configPanel}
          </div>
        ) : null}
      </div>

      {mobilePanel ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobilePanel(null)}
            aria-label="Close panel"
          />
          <div
            className={cn(
              "absolute inset-y-0 w-[88%] max-w-[340px] border-line bg-panel shadow-2xl animate-rise",
              mobilePanel === "palette" ? "left-0 border-r" : "right-0 border-l",
            )}
          >
            <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
              <span className="text-[11.5px] font-medium text-ink">
                {mobilePanel === "palette" ? "Add a node" : "Node settings"}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => setMobilePanel(null)}
              >
                <Settings2 className="size-3.5" />
              </Button>
            </div>
            <div className="h-[calc(100%-45px)]">
              {mobilePanel === "palette" ? (
                <NodePalette hasTrigger={hasTrigger} onAdd={addNode} />
              ) : (
                configPanel
              )}
            </div>
          </div>
        </div>
      ) : null}

      <Modal
        open={testOpen}
        onClose={() => setTestOpen(false)}
        title="Manual test payload"
        description="This JSON becomes the trigger input when you press Run. It is not persisted to the workflow graph."
        footer={
          <>
            <Button variant="ghost" onClick={() => setTestOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={saveTestInput}>
              Use payload
            </Button>
          </>
        }
      >
        <Textarea
          value={testDraft}
          onChange={(event) => setTestDraft(event.target.value)}
          className="min-h-[220px] font-mono text-[11.5px]"
          spellCheck={false}
          placeholder={'{\n  "score": 82,\n  "name": "Ada Lovelace"\n}'}
        />
        {testError ? (
          <p className="mt-2 text-[11px] text-danger">{testError}</p>
        ) : (
          <p className="mt-2 text-[10.5px] text-faint">
            Tip: conditions such as <code className="font-mono">input.score &gt;= 70</code> can be
            tested by changing this object.
          </p>
        )}
      </Modal>

      <Modal
        open={issuesOpen}
        onClose={() => setIssuesOpen(false)}
        title="Graph validation"
        description="Fix these issues before saving or running the workflow."
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setIssuesOpen(false)}>
            Back to canvas
          </Button>
        }
      >
        <div className="space-y-2">
          {validationErrors.map((error) => (
            <div
              key={error}
              className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/[0.05] px-3 py-2 text-[11.5px] leading-relaxed text-danger/90"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteNodeId(null)}
        title="Delete this node?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” and its connections will be removed from the graph.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteNodeId(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDeleteNode}>
              <Trash2 className="size-3.5" /> Delete node
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-muted">
          Existing run history keeps its records. Save the workflow to persist the new shape.
        </p>
      </Modal>

      <Modal
        open={deleteWorkflowOpen}
        onClose={() => setDeleteWorkflowOpen(false)}
        title="Delete this workflow?"
        description={`“${name}” and all of its run history will be removed permanently.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteWorkflowOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={deleteWorkflow} disabled={deletingWorkflow}>
              <Trash2 className="size-3.5" />
              {deletingWorkflow ? "Deleting…" : "Delete workflow"}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-muted">
          Webhook callers will receive a 404 and any pending runs will be deleted with the workflow.
        </p>
      </Modal>
    </div>
  );
}

export function Builder(props: {
  workflow: BuilderWorkflow;
  credentials: BuilderCredential[];
  latestRun: BuilderRun | null;
  aiConfigured: boolean;
}) {
  return (
    <ReactFlowProvider>
      <BuilderInner {...props} />
    </ReactFlowProvider>
  );
}
