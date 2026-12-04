import { and, eq } from "drizzle-orm";
import { decryptJson } from "./crypto";
import { db } from "./db";
import { credentials } from "./db/schema";
import type { CredentialPayload } from "./types";

export async function loadCredential(
  credentialId: string,
  userId: string,
): Promise<CredentialPayload | null> {
  if (!credentialId) return null;

  const rows = await db
    .select({
      type: credentials.type,
      encryptedData: credentials.encryptedData,
    })
    .from(credentials)
    .where(and(eq(credentials.id, credentialId), eq(credentials.userId, userId)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const data = decryptJson<Record<string, string>>(row.encryptedData);
  return { type: row.type, data };
}

export function credentialHeaders(credential: CredentialPayload): Record<string, string> {
  if (credential.type === "bearer") {
    return { Authorization: `Bearer ${credential.data.token ?? ""}` };
  }
  if (credential.type === "basic") {
    const raw = `${credential.data.username ?? ""}:${credential.data.password ?? ""}`;
    return { Authorization: `Basic ${Buffer.from(raw).toString("base64")}` };
  }
  if (credential.type === "apiKey") {
    const header = credential.data.headerName || "X-API-Key";
    return { [header]: credential.data.keyValue ?? "" };
  }
  return {};
}
