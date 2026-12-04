import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkflowsView } from "@/components/workflows/workflows-view";
import { getSession } from "@/lib/auth";
import { getWorkflowsForUser } from "@/lib/db/queries";

export const metadata: Metadata = {
  title: "Workflows",
};

export const dynamic = "force-dynamic";

export default async function WorkflowsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const [workflows, params] = await Promise.all([getWorkflowsForUser(user.id), searchParams]);

  return <WorkflowsView workflows={workflows} initialNew={params.new === "1"} />;
}
