import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, readJsonBody } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getWorkflowForUser } from "@/lib/db/queries";
import { workflows } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { updateWorkflowSchema } from "@/lib/validation";
import {
  assertWebhookTokenAvailable,
  ensureWebhookToken,
  syncWorkflowSchedule,
} from "@/lib/workflow-service";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);
  const { id } = await params;
  const workflow = await getWorkflowForUser(id, user.id);
  if (!workflow) return apiError("Workflow not found.", 404);
  return NextResponse.json({ workflow });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const limit = rateLimit(`workflow:update:${user.id}`, 120, 60_000);
  if (!limit.ok) return apiError("Too many saves. Slow down for a moment.", 429);

  const { id } = await params;
  const existing = await getWorkflowForUser(id, user.id);
  if (!existing) return apiError("Workflow not found.", 404);

  const body = await readJsonBody(request);
  if (body === null) return apiError("Invalid JSON payload.", 400);
  const parsed = updateWorkflowSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid workflow update.", 400);
  }

  const input = parsed.data;
  let graph = input.graph ?? existing.graph;
  let webhookToken = existing.webhookToken;

  if (input.graph) {
    const normalized = ensureWebhookToken(graph);
    graph = normalized.graph;
    webhookToken = normalized.webhookToken;
    if (!(await assertWebhookTokenAvailable(webhookToken, existing.id))) {
      return apiError("That webhook token is already in use. Regenerate it and try again.", 409);
    }
  }

  const status = input.status ?? existing.status;

  try {
    await db
      .update(workflows)
      .set({
        name: input.name ?? existing.name,
        description: input.description ?? existing.description,
        status,
        graph,
        webhookToken,
        updatedAt: new Date(),
      })
      .where(and(eq(workflows.id, id), eq(workflows.userId, user.id)));
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return apiError("That webhook token is already in use.", 409);
    }
    throw error;
  }

  await syncWorkflowSchedule(id, graph, status);

  const updated = await getWorkflowForUser(id, user.id);
  return NextResponse.json({ workflow: updated });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);
  const { id } = await params;

  const rows = await db
    .delete(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.userId, user.id)))
    .returning({ id: workflows.id });

  if (rows.length === 0) return apiError("Workflow not found.", 404);
  return NextResponse.json({ ok: true });
}
