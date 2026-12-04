"use client";

import {
  Bot,
  CalendarClock,
  Check,
  Code2,
  GitBranch,
  Globe2,
  Loader2,
  Sparkles,
  Workflow as WorkflowIcon,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { WORKFLOW_TEMPLATES, type WorkflowTemplateId } from "@/lib/templates";
import { cn } from "@/lib/utils";

const templateIcons = {
  blank: WorkflowIcon,
  healthCheck: CalendarClock,
  supportTriage: Bot,
  releaseDigest: Sparkles,
  leadRouter: GitBranch,
} satisfies Record<WorkflowTemplateId, typeof WorkflowIcon>;

export function NewWorkflowDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [selected, setSelected] = useState<WorkflowTemplateId>("blank");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const template = WORKFLOW_TEMPLATES.find((entry) => entry.id === selected);
  const effectiveName = name || template?.name || "Untitled workflow";

  async function create() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: selected, name: effectiveName }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not create the workflow.");
      toast.success("Workflow created", { description: "Opening the builder…" });
      onClose();
      router.push(`/workflows/${payload.workflow.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New workflow"
      description="Pick a starting point. Every node stays editable after creation."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={create} disabled={loading || !effectiveName.trim()}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
            {loading ? "Creating…" : "Create workflow"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="workflow-name">Name</Label>
          <Input
            id="workflow-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={template?.name ?? "Untitled workflow"}
            maxLength={80}
          />
        </div>

        <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.09em] text-muted">
            Template
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {WORKFLOW_TEMPLATES.map((entry) => {
              const Icon = templateIcons[entry.id];
              const active = selected === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setSelected(entry.id);
                    setName(entry.name);
                    setError(null);
                  }}
                  className={cn(
                    "relative rounded-lg border p-3 text-left transition-all",
                    active
                      ? "border-lime/40 bg-lime/[0.055]"
                      : "border-line bg-black/10 hover:border-line-strong hover:bg-white/[0.025]",
                  )}
                  aria-pressed={active}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "grid size-7 place-items-center rounded-md border",
                        active
                          ? "border-lime/20 bg-lime/10 text-lime"
                          : "border-line bg-raised text-muted",
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    {active ? (
                      <span className="grid size-4 place-items-center rounded-full bg-lime text-[#0a0e05]">
                        <Check className="size-2.5" />
                      </span>
                    ) : (
                      <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.06em] text-faint">
                        {entry.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-[12.5px] font-medium text-ink">{entry.name}</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
                    {entry.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {selected === "supportTriage" || selected === "releaseDigest" ? (
          <div className="flex items-start gap-2 rounded-lg border border-violet/15 bg-violet/[0.04] px-3 py-2.5">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-violet" />
            <p className="text-[10.5px] leading-relaxed text-muted">
              This template includes an AI step. Without an API key it runs in simulated mode and
              labels the output clearly; add{" "}
              <code className="font-mono text-violet">AI_API_KEY</code> to call a real model.
            </p>
          </div>
        ) : selected === "healthCheck" ? (
          <div className="flex items-start gap-2 rounded-lg border border-sky/15 bg-sky/[0.04] px-3 py-2.5">
            <Globe2 className="mt-0.5 size-3.5 shrink-0 text-sky" />
            <p className="text-[10.5px] leading-relaxed text-muted">
              HTTP nodes point at the built-in{" "}
              <code className="font-mono text-sky">/api/demo/echo</code> endpoint, so the template
              works offline. Swap in any API URL later.
            </p>
          </div>
        ) : selected === "blank" ? (
          <div className="flex items-start gap-2 rounded-lg border border-line bg-black/15 px-3 py-2.5">
            <Code2 className="mt-0.5 size-3.5 shrink-0 text-faint" />
            <p className="text-[10.5px] leading-relaxed text-faint">
              A blank workflow starts with just a manual trigger. Add nodes from the palette and
              connect them by dragging between handles.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-lg border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[11.5px] text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
