import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, getClientIp, readJsonBody } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getWorkflowsForUser } from "@/lib/db/queries";
import { workflows } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { buildTemplateGraph, templateLabel, WORKFLOW_TEMPLATES } from "@/lib/templates";
import { createWorkflowSchema } from "@/lib/validation";
import {
  assertWebhookTokenAvailable,
  ensureWebhookToken,
  syncWorkflowSchedule,
} from "@/lib/workflow-service";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);
  return NextResponse.json({ workflows: await getWorkflowsForUser(user.id) });
}

export async function POST(request: Request) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const limit = rateLimit(`workflow:create:${user.id}:${getClientIp(request)}`, 20, 60_000);
  if (!limit.ok) return apiError("Too many workflow creations. Slow down.", 429);

  const body = await readJsonBody(request);
  if (body === null) return apiError("Invalid JSON payload.", 400);
  const parsed = createWorkflowSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid workflow.", 400);
  }

  const count = await db
    .select({ id: workflows.id })
    .from(workflows)
    .where(eq(workflows.userId, user.id));
  if (count.length >= 40) {
    return apiError("You have reached the 40-workflow limit for this demo workspace.", 400);
  }

  const template = WORKFLOW_TEMPLATES.find((entry) => entry.id === parsed.data.template);
  const baseUrl = process.env.APP_URL || new URL(request.url).origin;
  const rawGraph = buildTemplateGraph(parsed.data.template, { baseUrl });
  const { graph, webhookToken } = ensureWebhookToken(rawGraph);

  if (!(await assertWebhookTokenAvailable(webhookToken))) {
    return apiError("That webhook token is already in use. Please try again.", 409);
  }

  const name = parsed.data.name?.trim() || templateLabel(parsed.data.template);
  const description = parsed.data.description ?? template?.description ?? "";

  const [workflow] = await db
    .insert(workflows)
    .values({
      userId: user.id,
      name,
      description,
      status: "draft",
      graph,
      webhookToken,
    })
    .returning();

  if (!workflow) return apiError("Could not create the workflow.", 500);

  await syncWorkflowSchedule(workflow.id, graph, workflow.status);

  return NextResponse.json({ workflow }, { status: 201 });
}
