import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CredentialsManager } from "@/components/credentials-manager";
import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth";
import { getCredentialsForUser } from "@/lib/db/queries";

export const metadata: Metadata = {
  title: "Credentials",
};

export const dynamic = "force-dynamic";

export default async function CredentialsPage() {
  const user = await getSession();
  if (!user) redirect("/login");

  const credentials = await getCredentialsForUser(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Secrets"
        title="Credentials"
        description="Reusable auth values for HTTP nodes. Encrypted at rest, decrypted only inside the worker at execution time."
      />
      <CredentialsManager initial={credentials} />
    </div>
  );
}
