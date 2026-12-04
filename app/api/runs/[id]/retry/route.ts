import { NextResponse } from "next/server";
import { apiError, getClientIp } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getRunDetail } from "@/lib/db/queries";
import { enqueueRun } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const limit = rateLimit(`run:retry:${user.id}:${getClientIp(request)}`, 20, 60_000);
  if (!limit.ok) return apiError("Too many retries. Wait a moment.", 429);

  const { id } = await params;
  const detail = await getRunDetail(id, user.id);
  if (!detail) return apiError("Run not found.", 404);
  if (detail.run.status === "running" || detail.run.status === "queued") {
    return apiError("This run is still in flight.", 409);
  }

  const runId = await enqueueRun({
    workflowId: detail.run.workflowId,
    trigger: "retry",
    input: detail.run.input,
  });

  return NextResponse.json({ runId, queued: true }, { status: 202 });
}
