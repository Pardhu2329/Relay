"use client";

import cronstrue from "cronstrue";
import { Braces, CalendarClock, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { NodeIcon } from "@/components/node-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { nextCronDate } from "@/lib/cron";
import { toStepKey, upstreamNodes } from "@/lib/engine/interpolate";
import { isTriggerType, makeWebhookToken, nodeDefinition } from "@/lib/nodes";
import type { NodeType, WorkflowGraph, WorkflowNode } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import type { BuilderCredential } from "./types";

interface NodeConfigProps {
  node: WorkflowNode;
  graph: WorkflowGraph;
  credentials: BuilderCredential[];
  aiConfigured: boolean;
  onChange: (node: WorkflowNode) => void;
  onDelete: () => void;
  onClose: () => void;
  onOpenTestInput: () => void;
}

const timezoneOptions = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const cronPresets = [
  { label: "Every 15 min", value: "*/15 * * * *" },
  { label: "Hourly", value: "0 * * * *" },
  { label: "Daily · 9am", value: "0 9 * * *" },
  { label: "Weekdays · 9am", value: "0 9 * * 1-5" },
];

function HeadersEditor({
  headers,
  onChange,
}: {
  headers: Record<string, string>;
  onChange: (headers: Record<string, string>) => void;
}) {
  const [rows, setRows] = useState(() =>
    Object.entries(headers ?? {}).map(([key, value], index) => ({
      id: `${index}-${key}`,
      key,
      value,
    })),
  );

  function commit(next: typeof rows) {
    setRows(next);
    const result: Record<string, string> = {};
    for (const row of next) {
      if (row.key.trim()) result[row.key.trim()] = row.value;
    }
    onChange(result);
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Label className="mb-0">Headers</Label>
        <button
          type="button"
          onClick={() => commit([...rows, { id: `new-${Date.now()}`, key: "", value: "" }])}
          className="flex items-center gap-1 text-[10px] text-muted transition-colors hover:text-lime"
        >
          <Plus className="size-3" /> Add
        </button>
      </div>
      <div className="space-y-1.5">
        {rows.length === 0 ? (
          <p className="rounded-md border border-dashed border-line px-2.5 py-2 text-[10.5px] text-faint">
            No custom headers.
          </p>
        ) : null}
        {rows.map((row) => (
          <div key={row.id} className="flex items-center gap-1.5">
            <Input
              value={row.key}
              onChange={(event) =>
                commit(
                  rows.map((entry) =>
                    entry.id === row.id ? { ...entry, key: event.target.value } : entry,
                  ),
                )
              }
              placeholder="Header"
              className="h-8 flex-1 font-mono text-[10.5px]"
            />
            <Input
              value={row.value}
              onChange={(event) =>
                commit(
                  rows.map((entry) =>
                    entry.id === row.id ? { ...entry, value: event.target.value } : entry,
                  ),
                )
              }
              placeholder="Value"
              className="h-8 flex-[1.4] font-mono text-[10.5px]"
            />
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-faint hover:text-danger"
              onClick={() => commit(rows.filter((entry) => entry.id !== row.id))}
              aria-label="Remove header"
            >
              <X className="size-3" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function DataReferences({ graph, node }: { graph: WorkflowGraph; node: WorkflowNode }) {
  const used = new Set<string>();
  const keyById = new Map<string, string>();
  for (const entry of graph.nodes) {
    keyById.set(entry.id, toStepKey(entry.name, used));
  }
  const upstream = upstreamNodes(graph, node);
  const references = [
    { label: "input", expression: "{{ input }}" },
    { label: "trigger", expression: "{{ trigger }}" },
    ...upstream.slice(-5).map((entry) => ({
      label: keyById.get(entry.id) ?? entry.name,
      expression: `{{ steps.${keyById.get(entry.id)} }}`,
    })),
  ];

  async function copy(expression: string) {
    try {
      await navigator.clipboard.writeText(expression);
      toast.success("Copied template reference");
    } catch {
      toast.error("Could not copy to the clipboard.");
    }
  }

  return (
    <details className="group rounded-lg border border-line bg-black/15">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5">
        <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-muted">
          <Braces className="size-3 text-faint" /> Data references
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
          click to copy
        </span>
      </summary>
      <div className="space-y-1 border-t border-line px-3 py-2.5">
        {references.map((reference) => (
          <button
            key={reference.label}
            type="button"
            onClick={() => copy(reference.expression)}
            className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left hover:bg-white/[0.04]"
          >
            <span className="font-mono text-[9.5px] text-muted">{reference.label}</span>
            <span className="truncate font-mono text-[9px] text-faint">{reference.expression}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

function nodeIntro(type: NodeType): string {
  const intros: Record<NodeType, string> = {
    manualTrigger:
      "Runs on demand from the builder or the API. This trigger never fires on its own.",
    webhookTrigger:
      "Any active workflow exposes a unique POST endpoint. Add a secret to verify the caller.",
    scheduleTrigger:
      "Cron schedules are evaluated by the worker in the timezone below. Drafts never fire.",
    httpRequest:
      "Calls any HTTP endpoint. URL, headers, and body support {{ template }} references.",
    transform:
      "Runs synchronously in a vm sandbox with a 2s timeout. Return the value for the next node.",
    condition:
      "Routes the run down the true or false branch. The input is passed through unchanged.",
    ai: "Calls an OpenAI-compatible chat endpoint. Without a key it returns a labeled simulated response.",
    delay:
      "Pauses the worker for up to 60 seconds. Long waits should become separate scheduled jobs.",
  };
  return intros[type];
}

export function NodeConfig({
  node,
  graph,
  credentials,
  aiConfigured,
  onChange,
  onDelete,
  onClose,
  onOpenTestInput,
}: NodeConfigProps) {
  const definition = nodeDefinition(node.type);
  const config = node.config as Record<string, unknown>;
  const trigger = isTriggerType(node.type);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  function patch(patch: Record<string, unknown>) {
    onChange({ ...node, config: { ...config, ...patch } });
  }

  function patchName(name: string) {
    onChange({ ...node, name });
  }

  const webhookToken = String(config.token ?? "");
  const cron = String(config.cron ?? "");
  const timezone = String(config.timezone ?? "UTC");
  let cronHuman = "";
  try {
    if (cron) {
      cronHuman = cronstrue.toString(cron, {
        throwExceptionOnParseError: false,
        verbose: false,
      });
    }
  } catch {
    cronHuman = "Invalid cron expression";
  }
  const nextRun = cron ? nextCronDate(cron, timezone) : null;

  return (
    <div className="flex h-full flex-col bg-panel/55">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid size-8 shrink-0 place-items-center rounded-lg border"
            style={{
              color: definition.color,
              borderColor: `${definition.color}2e`,
              background: `${definition.color}12`,
            }}
          >
            <NodeIcon type={node.type} className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium text-ink">{definition.label}</p>
            <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
              {trigger ? "trigger node" : definition.category}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          onClick={onClose}
          aria-label="Close settings"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <p className="text-[10.5px] leading-relaxed text-faint">{nodeIntro(node.type)}</p>

        <div>
          <Label htmlFor="node-name">Name</Label>
          <Input
            id="node-name"
            value={node.name}
            onChange={(event) => patchName(event.target.value)}
            maxLength={80}
          />
        </div>

        {node.type === "manualTrigger" ? (
          <div className="rounded-lg border border-line bg-black/15 p-3">
            <p className="text-[10.5px] leading-relaxed text-muted">
              Manual runs accept an arbitrary JSON payload. It becomes{" "}
              <code className="font-mono text-[9.5px] text-lime">input</code> for the first action.
            </p>
            <Button variant="secondary" size="sm" className="mt-2.5" onClick={onOpenTestInput}>
              <Braces className="size-3.5" /> Edit test payload
            </Button>
          </div>
        ) : null}

        {node.type === "webhookTrigger" ? (
          <div className="space-y-3">
            <div>
              <Label>Webhook URL</Label>
              <div className="flex items-center gap-1.5 rounded-lg border border-line bg-[#0a0c0d] px-2.5 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-muted">
                  {origin}/api/webhooks/{webhookToken || "…"}
                </code>
                <CopyButton
                  value={`${origin}/api/webhooks/${webhookToken}`}
                  label="Copy webhook URL"
                />
              </div>
              <FieldHint>
                The endpoint only accepts requests while the workflow is active. POST JSON or text.
              </FieldHint>
            </div>

            <div>
              <Label htmlFor="webhook-secret">Shared secret (optional)</Label>
              <Input
                id="webhook-secret"
                value={String(config.secret ?? "")}
                onChange={(event) => patch({ secret: event.target.value })}
                placeholder="Leave empty to accept unsigned calls"
                autoComplete="off"
              />
              <FieldHint>
                When set, callers must send it as the{" "}
                <code className="font-mono">x-relay-secret</code> header.
              </FieldHint>
            </div>

            <Button
              variant="ghost"
              size="sm"
              className="text-[10.5px] text-faint"
              onClick={() => patch({ token: makeWebhookToken() })}
            >
              <RefreshCw className="size-3" /> Regenerate token
            </Button>
          </div>
        ) : null}

        {node.type === "scheduleTrigger" ? (
          <div className="space-y-3">
            <div>
              <Label htmlFor="cron">Cron expression</Label>
              <Input
                id="cron"
                value={cron}
                onChange={(event) => patch({ cron: event.target.value })}
                className="font-mono text-[12px]"
                placeholder="*/15 * * * *"
              />
              <FieldHint>{cronHuman || "Use standard five-field cron syntax."}</FieldHint>
            </div>
            <div className="flex flex-wrap gap-1">
              {cronPresets.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => patch({ cron: preset.value })}
                  className={cn(
                    "rounded-md border px-2 py-1 font-mono text-[8.5px] transition-colors",
                    cron === preset.value
                      ? "border-lime/30 bg-lime/10 text-lime"
                      : "border-line bg-black/20 text-faint hover:text-muted",
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div>
              <Label htmlFor="timezone">Timezone</Label>
              <Select
                id="timezone"
                value={timezone}
                onChange={(event) => patch({ timezone: event.target.value })}
                className="h-9"
              >
                {timezoneOptions.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </Select>
            </div>
            <div className="rounded-lg border border-line bg-black/20 px-3 py-2.5">
              <p className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                <CalendarClock className="size-3" /> next run
              </p>
              <p className="mt-1 text-[11px] text-ink">
                {nextRun ? formatDate(nextRun, { weekday: "short" }) : "Schedule is invalid"}
              </p>
              <p className="mt-1 text-[9.5px] text-faint">
                Only fires when the workflow is active.
              </p>
            </div>
          </div>
        ) : null}

        {node.type === "httpRequest" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-[92px_1fr] gap-1.5">
              <div>
                <Label htmlFor="method">Method</Label>
                <Select
                  id="method"
                  value={String(config.method ?? "GET")}
                  onChange={(event) => patch({ method: event.target.value })}
                  className="h-9 font-mono text-[10.5px]"
                >
                  {["GET", "POST", "PUT", "PATCH", "DELETE"].map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="url">URL</Label>
                <Input
                  id="url"
                  value={String(config.url ?? "")}
                  onChange={(event) => patch({ url: event.target.value })}
                  className="h-9 font-mono text-[10.5px]"
                  placeholder="https://api.example.com/…"
                />
              </div>
            </div>

            <HeadersEditor
              key={node.id}
              headers={(config.headers ?? {}) as Record<string, string>}
              onChange={(headers) => patch({ headers })}
            />

            <div>
              <Label htmlFor="body">Body</Label>
              <Textarea
                id="body"
                value={String(config.body ?? "")}
                onChange={(event) => patch({ body: event.target.value })}
                className="min-h-[84px] font-mono text-[10.5px]"
                placeholder='{"event":"{{ trigger.body.type }}"}'
                spellCheck={false}
              />
              <FieldHint>
                Templates resolve before the request; an object result is sent as JSON.
              </FieldHint>
            </div>

            <div>
              <Label htmlFor="credential">Credential</Label>
              <Select
                id="credential"
                value={String(config.credentialId ?? "")}
                onChange={(event) => patch({ credentialId: event.target.value })}
                className="h-9"
              >
                <option value="">No credential</option>
                {credentials.map((credential) => (
                  <option key={credential.id} value={credential.id}>
                    {credential.name} · {credential.type}
                  </option>
                ))}
              </Select>
              <FieldHint>
                Attached as an authorization/header value inside the worker at execution time.
              </FieldHint>
            </div>

            <details className="rounded-lg border border-line bg-black/15">
              <summary className="cursor-pointer list-none px-3 py-2 font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
                Advanced
              </summary>
              <div className="grid grid-cols-2 gap-2 border-t border-line px-3 py-3">
                <div>
                  <Label htmlFor="timeout">Timeout (ms)</Label>
                  <Input
                    id="timeout"
                    type="number"
                    min={1000}
                    max={60000}
                    value={Number(config.timeoutMs ?? 10000)}
                    onChange={(event) => patch({ timeoutMs: Number(event.target.value) })}
                    className="h-8 font-mono text-[10.5px]"
                  />
                </div>
                <div>
                  <Label htmlFor="attempts">Attempts</Label>
                  <Input
                    id="attempts"
                    type="number"
                    min={1}
                    max={5}
                    value={Number(config.maxAttempts ?? 3)}
                    onChange={(event) => patch({ maxAttempts: Number(event.target.value) })}
                    className="h-8 font-mono text-[10.5px]"
                  />
                </div>
                <label className="col-span-2 mt-1 flex items-center gap-2 text-[10.5px] text-muted">
                  <input
                    type="checkbox"
                    checked={config.throwOnError !== false}
                    onChange={(event) => patch({ throwOnError: event.target.checked })}
                    className="size-3.5 rounded border-line bg-black accent-lime"
                  />
                  Fail the run on non-2xx responses
                </label>
              </div>
            </details>
          </div>
        ) : null}

        {node.type === "transform" ? (
          <div className="space-y-2">
            <Label htmlFor="code">JavaScript</Label>
            <Textarea
              id="code"
              value={String(config.code ?? "")}
              onChange={(event) => patch({ code: event.target.value })}
              className="min-h-[240px] font-mono text-[10.5px] leading-[1.7]"
              spellCheck={false}
            />
            <FieldHint>
              Return a value synchronously. Context: <code className="font-mono">input</code>,{" "}
              <code className="font-mono">trigger</code>, <code className="font-mono">steps</code>.
              Timeout 2s.
            </FieldHint>
          </div>
        ) : null}

        {node.type === "condition" ? (
          <div className="space-y-2">
            <Label htmlFor="expression">JavaScript expression</Label>
            <Textarea
              id="expression"
              value={String(config.expression ?? "")}
              onChange={(event) => patch({ expression: event.target.value })}
              className="min-h-[96px] font-mono text-[10.5px]"
              placeholder='input.body.plan === "enterprise"'
              spellCheck={false}
            />
            <FieldHint>
              Must return a truthy value. Use <code className="font-mono">input</code> for the
              incoming payload, or template references such as{" "}
              <code className="font-mono">{"{{ steps.check.body.ok }}"}</code>.
            </FieldHint>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-md border border-success/20 bg-success/[0.05] px-2.5 py-2">
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-success">true</p>
                <p className="mt-0.5 text-[9.5px] text-faint">Top branch continues</p>
              </div>
              <div className="rounded-md border border-danger/20 bg-danger/[0.04] px-2.5 py-2">
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-danger">false</p>
                <p className="mt-0.5 text-[9.5px] text-faint">Bottom branch continues</p>
              </div>
            </div>
          </div>
        ) : null}

        {node.type === "ai" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant={aiConfigured ? "lime" : "violet"} dot>
                {aiConfigured ? "live provider" : "simulated mode"}
              </Badge>
              <Sparkles className="size-3.5 text-violet" />
            </div>
            <div>
              <Label htmlFor="system">System prompt</Label>
              <Textarea
                id="system"
                value={String(config.system ?? "")}
                onChange={(event) => patch({ system: event.target.value })}
                className="min-h-[70px] text-[11px]"
              />
            </div>
            <div>
              <Label htmlFor="prompt">Prompt</Label>
              <Textarea
                id="prompt"
                value={String(config.prompt ?? "")}
                onChange={(event) => patch({ prompt: event.target.value })}
                className="min-h-[140px] font-mono text-[10.5px]"
                spellCheck={false}
              />
              <FieldHint>
                Templates are resolved first. The result is stored as{" "}
                <code className="font-mono">{"{ text, model, simulated }"}</code>.
              </FieldHint>
            </div>
            <div className="grid grid-cols-[1fr_78px] gap-2">
              <div>
                <Label htmlFor="model">Model override</Label>
                <Input
                  id="model"
                  value={String(config.model ?? "")}
                  onChange={(event) => patch({ model: event.target.value })}
                  placeholder="default from AI_MODEL"
                  className="h-8 font-mono text-[10px]"
                />
              </div>
              <div>
                <Label htmlFor="ai-attempts">Attempts</Label>
                <Input
                  id="ai-attempts"
                  type="number"
                  min={1}
                  max={5}
                  value={Number(config.maxAttempts ?? 2)}
                  onChange={(event) => patch({ maxAttempts: Number(event.target.value) })}
                  className="h-8 font-mono text-[10px]"
                />
              </div>
            </div>
            {!aiConfigured ? (
              <p className="rounded-md border border-violet/15 bg-violet/[0.05] px-2.5 py-2 text-[9.5px] leading-relaxed text-faint">
                No <code className="font-mono text-violet">AI_API_KEY</code> is configured. This
                node returns a deterministic simulated response and marks the run output as
                simulated.
              </p>
            ) : null}
          </div>
        ) : null}

        {node.type === "delay" ? (
          <div>
            <Label htmlFor="seconds">Seconds</Label>
            <Input
              id="seconds"
              type="number"
              min={0}
              max={60}
              value={Number(config.seconds ?? 0)}
              onChange={(event) => patch({ seconds: Number(event.target.value) })}
              className="h-9 w-28 font-mono text-[12px]"
            />
            <FieldHint>
              The worker occupies a concurrency slot while waiting. Keep production waits short.
            </FieldHint>
          </div>
        ) : null}

        <DataReferences graph={graph} node={node} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1">
          <code className="truncate font-mono text-[8.5px] text-faint">{node.id}</code>
          <CopyButton value={node.id} label="Copy node id" />
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="shrink-0 text-[10px] text-faint hover:text-danger"
        >
          <Trash2 className="size-3" /> Delete
        </Button>
      </div>
    </div>
  );
}
