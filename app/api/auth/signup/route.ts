import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiError, getClientIp, readJsonBody } from "@/lib/api";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { createStarterWorkflow } from "@/lib/demo-data";
import { hashPassword } from "@/lib/password";
import { rateLimit } from "@/lib/rate-limit";
import { signupSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limit = rateLimit(`signup:${getClientIp(request)}`, 5, 60_000);
  if (!limit.ok) {
    return apiError("Too many sign-up attempts. Try again in a minute.", 429);
  }

  const body = await readJsonBody(request);
  if (body === null) return apiError("Invalid JSON payload.", 400);

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Check your details.", 400);
  }

  const { name, email, password } = parsed.data;

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing[0]) {
    return apiError("An account with that email already exists.", 409);
  }

  const passwordHash = await hashPassword(password);

  let user: { id: string; name: string; email: string } | undefined;
  try {
    const rows = await db
      .insert(users)
      .values({ name, email, passwordHash })
      .returning({ id: users.id, name: users.name, email: users.email });
    user = rows[0];
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return apiError("An account with that email already exists.", 409);
    }
    throw error;
  }

  if (!user) return apiError("Could not create the account.", 500);

  try {
    await createStarterWorkflow(user.id);
  } catch (error) {
    console.error("[relay] could not create starter workflow:", error);
  }

  const session = await createSession(user.id);
  const response = NextResponse.json({ user }, { status: 201 });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return response;
}
