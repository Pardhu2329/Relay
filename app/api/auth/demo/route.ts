import { NextResponse } from "next/server";
import { apiError, getClientIp } from "@/lib/api";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { createGuestUser } from "@/lib/demo-data";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const shortLimit = rateLimit(`demo:short:${ip}`, 4, 60_000);
  const hourlyLimit = rateLimit(`demo:hour:${ip}`, 12, 3_600_000);
  if (!shortLimit.ok || !hourlyLimit.ok) {
    return apiError("Demo workspaces are being created too quickly. Try again shortly.", 429);
  }

  const baseUrl = process.env.APP_URL || new URL(request.url).origin;

  try {
    const guest = await createGuestUser(baseUrl);
    const session = await createSession(guest.userId);
    const response = NextResponse.json(
      {
        ok: true,
        user: { email: guest.email, name: "Guest operator" },
        redirect: "/dashboard",
      },
      { status: 201 },
    );
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
    return response;
  } catch (error) {
    console.error("[relay] demo provisioning failed:", error);
    return apiError(
      "Could not provision the demo workspace. Check that the database is migrated and reachable.",
      500,
    );
  }
}
