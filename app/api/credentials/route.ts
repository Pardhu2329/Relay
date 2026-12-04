import { NextResponse } from "next/server";
import { apiError, getClientIp, readJsonBody } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { encryptJson } from "@/lib/crypto";
import { db } from "@/lib/db";
import { getCredentialsForUser } from "@/lib/db/queries";
import { credentials } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { credentialSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);
  return NextResponse.json({ credentials: await getCredentialsForUser(user.id) });
}

export async function POST(request: Request) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);

  const limit = rateLimit(`credential:create:${user.id}:${getClientIp(request)}`, 15, 60_000);
  if (!limit.ok) return apiError("Too many credential changes. Wait a moment.", 429);

  const body = await readJsonBody(request);
  if (body === null) return apiError("Invalid JSON payload.", 400);
  const parsed = credentialSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message ?? "Invalid credential.", 400);
  }

  const input = parsed.data;
  const data =
    input.type === "bearer"
      ? { token: input.token }
      : input.type === "basic"
        ? { username: input.username, password: input.password }
        : { headerName: input.headerName, keyValue: input.keyValue };

  const [created] = await db
    .insert(credentials)
    .values({
      userId: user.id,
      name: input.name,
      type: input.type,
      encryptedData: encryptJson(data),
    })
    .returning({
      id: credentials.id,
      name: credentials.name,
      type: credentials.type,
      createdAt: credentials.createdAt,
    });

  if (!created) return apiError("Could not save the credential.", 500);
  return NextResponse.json({ credential: created }, { status: 201 });
}
