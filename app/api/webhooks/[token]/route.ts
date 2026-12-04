import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, getClientIp } from "@/lib/api";
import { constantTimeEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { workflows } from "@/lib/db/schema";
import { enqueueRun } from "@/lib/queue";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256_000;

function pickHeaders(headers: Headers): Record<string, string> {
  const allowed = [
    "content-type",
    "user-agent",
    "x-request-id",
    "x-github-event",
    "x-gitlab-event",
    "x-event-type",
  ];
  const result: Record<string, string> = {};
  for (const key of allowed) {
    const value = headers.get(key);
    if (value) result[key] = value.slice(0, 500);
  }
  return result;
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = getClientIp(request);
  const { token } = await params;

  const limit = rateLimit(`webhook:${token}:${ip}`, 60, 60_000);
  if (!limit.ok) return apiError("Webhook rate limit exceeded.", 429);

  const [workflow] = await db
    .select({
      id: workflows.id,
      status: workflows.status,
      graph: workflows.graph,
    })
    .from(workflows)
    .where(and(eq(workflows.webhookToken, token), eq(workflows.status, "active")))
    .limit(1);

  if (!workflow) return apiError("Webhook not found.", 404);

  const trigger = workflow.graph.nodes.find((node) => node.type === "webhookTrigger");
  const secret = String(trigger?.config.secret ?? "").trim();
  if (secret) {
    const provided =
      request.headers.get("x-relay-secret") ??
      new URL(request.url).searchParams.get("secret") ??
      "";
    if (!provided || !constantTimeEqual(provided, secret)) {
      return apiError("Invalid webhook secret.", 401);
    }
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) {
    return apiError("Webhook payload is too large (limit 256KB).", 413);
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return apiError("Webhook payload is too large (limit 256KB).", 413);
  }

  const contentType = request.headers.get("content-type") ?? "";
  let body: unknown = raw;
  if (raw) {
    if (contentType.includes("json")) {
      try {
        body = JSON.parse(raw);
      } catch {
        return apiError("Request body is not valid JSON.", 400);
      }
    }
  } else {
    body = null;
  }

  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  delete query.secret;

  const runId = await enqueueRun({
    workflowId: workflow.id,
    trigger: "webhook",
    input: {
      body,
      headers: pickHeaders(request.headers),
      query,
      receivedAt: new Date().toISOString(),
    },
  });

  return NextResponse.json({ accepted: true, runId }, { status: 202 });
}
