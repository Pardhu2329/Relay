import { NextResponse } from "next/server";
import { apiError, getClientIp, readJsonBody } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getWorkflowForUser } from "@/lib/db/queries";
import { enqueueRun } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";
import { manualRunSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const limit = rateLimit(`run:manual:${user.id}:${getClientIp(request)}`, 30, 60_000);
  if (!limit.ok) return apiError("Too many manual runs. Wait a moment.", 429);

  const { id } = await params;
  const workflow = await getWorkflowForUser(id, user.id);
  if (!workflow) return apiError("Workflow not found.", 404);

  const body = await readJsonBody(request);
  if (body === null) return apiError("Invalid JSON payload.", 400);
  const parsed = manualRunSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid run input.", 400);
  }

  const input = parsed.data.input ?? {};
  const runId = await enqueueRun({ workflowId: workflow.id, trigger: "manual", input });

  return NextResponse.json({ runId, queued: true }, { status: 202 });
}
