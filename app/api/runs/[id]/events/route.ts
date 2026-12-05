import { apiError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getRunControl, getRunEventsAfter } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const { id } = await params;
  const control = await getRunControl(id, user.id);
  if (!control) return apiError("Run not found.", 404);

  const url = new URL(request.url);
  const afterRaw = Number(url.searchParams.get("after") ?? "0");
  let lastId = Number.isFinite(afterRaw) && afterRaw > 0 ? Math.floor(afterRaw) : 0;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };

      request.signal.addEventListener("abort", close);
      send("retry: 1200\n\n");

      try {
        while (!closed) {
          const events = await getRunEventsAfter(id, lastId);
          for (const event of events) {
            lastId = event.id;
            send(`id: ${event.id}\nevent: log\ndata: ${JSON.stringify(event)}\n\n`);
          }

          const current = await getRunControl(id, user.id);
          if (!current) {
            send(`event: done\ndata: ${JSON.stringify({ status: "missing" })}\n\n`);
            break;
          }
          if (current.status !== "running" && current.status !== "queued") {
            send(`event: done\ndata: ${JSON.stringify({ status: current.status })}\n\n`);
            break;
          }

          send(": keep-alive\n\n");
          await sleep(700);
        }
      } catch (error) {
        console.error("[relay] SSE stream error:", error);
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
