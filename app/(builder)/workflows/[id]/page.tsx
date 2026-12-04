import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Builder } from "@/components/builder/builder";
import type { BuilderRun } from "@/components/builder/types";
import { getSession } from "@/lib/auth";
import {
  getCredentialOptions,
  getLatestRunForWorkflow,
  getWorkflowForUser,
} from "@/lib/db/queries";

export const metadata: Metadata = {
  title: "Workflow builder",
};

export const dynamic = "force-dynamic";

export default async function WorkflowBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) redirect("/login");

  const { id } = await params;
  const workflow = await getWorkflowForUser(id, user.id);
  if (!workflow) notFound();

  const [credentials, latest] = await Promise.all([
    getCredentialOptions(user.id),
    getLatestRunForWorkflow(workflow.id),
  ]);

  const latestRun: BuilderRun | null = latest
    ? {
        id: latest.run.id,
        status: latest.run.status,
        trigger: latest.run.trigger,
        durationMs: latest.run.durationMs,
        error: latest.run.error,
        createdAt: latest.run.createdAt.toISOString(),
        output: latest.run.output,
        events: latest.events.map((event) => ({
          id: event.id,
          level: event.level,
          type: event.type,
          message: event.message,
          data: event.data,
          createdAt: event.createdAt.toISOString(),
        })),
        nodeRuns: latest.nodeRuns.map((node) => ({
          nodeId: node.nodeId,
          nodeName: node.nodeName,
          nodeType: node.nodeType,
          status: node.status,
          attempt: node.attempt,
          durationMs: node.durationMs,
          error: node.error,
        })),
      }
    : null;

  return (
    <Builder
      workflow={{
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        status: workflow.status,
        graph: workflow.graph,
        webhookToken: workflow.webhookToken,
        updatedAt: workflow.updatedAt.toISOString(),
      }}
      credentials={credentials}
      latestRun={latestRun}
      aiConfigured={Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY)}
    />
  );
}
