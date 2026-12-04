import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Create an account",
};

export default async function SignupPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <AuthShell>
      <AuthForm mode="signup" />
    </AuthShell>
  );
}
