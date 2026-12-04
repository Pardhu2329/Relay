import { NextResponse } from "next/server";
import { apiError, getClientIp } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function handle(request: Request) {
  const limit = rateLimit(`echo:${getClientIp(request)}`, 180, 60_000);
  if (!limit.ok) return apiError("Too many demo requests.", 429);

  const url = new URL(request.url);
  const fail = url.searchParams.get("fail") === "1";
  const raw = request.method === "GET" ? "" : await request.text();
  if (raw.length > 64_000) return apiError("Demo payload too large.", 413);

  let body: unknown = null;
  if (raw) {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("json")) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    } else {
      body = raw;
    }
  }

  const delay = Math.min(1000, Math.max(0, Number(url.searchParams.get("delay") ?? "0")));
  if (delay > 0) await sleep(delay);

  return NextResponse.json(
    {
      ok: !fail,
      requestId: `demo_${crypto.randomUUID().slice(0, 8)}`,
      method: request.method,
      receivedAt: new Date().toISOString(),
      query: Object.fromEntries(url.searchParams.entries()),
      body,
      authorizationPresent: Boolean(request.headers.get("authorization")),
      note: fail
        ? "Simulated upstream failure (fail=1)."
        : "Relay demo echo endpoint. Use ?fail=1 to simulate a 503.",
    },
    {
      status: fail ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
