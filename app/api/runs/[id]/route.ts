import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getRunDetail } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) return apiError("Unauthorized", 401);
  const { id } = await params;
  const detail = await getRunDetail(id, user.id);
  if (!detail) return apiError("Run not found.", 404);
  return NextResponse.json(detail);
}
