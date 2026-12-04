"use client";

import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DemoButton } from "@/components/demo-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isLogin = mode === "login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!isLogin && name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (password.length < 8 && !isLogin) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!isLogin && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isLogin ? { email, password } : { name, email, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "Something went wrong.");
      }
      window.location.assign("/dashboard");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div className="w-full">
      <div className="mb-8">
        <p className="mono-label">{isLogin ? "Welcome back" : "Create a workspace"}</p>
        <h1 className="mt-3 text-[28px] font-semibold tracking-[-0.04em] text-ink">
          {isLogin ? "Sign in to Relay" : "Start automating"}
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          {isLogin
            ? "Pick up where your workflows left off."
            : "A workspace, a starter workflow, and a real execution trail in under a minute."}
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {!isLogin ? (
          <div>
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Ada Lovelace"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              minLength={2}
              maxLength={60}
            />
          </div>
        ) : null}

        <div>
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {!isLogin ? (
              <span className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
                8+ characters
              </span>
            ) : null}
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isLogin ? "current-password" : "new-password"}
              placeholder={isLogin ? "Your password" : "At least 8 characters"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={isLogin ? 1 : 8}
              maxLength={128}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint transition-colors hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        </div>

        {!isLogin ? (
          <div>
            <Label htmlFor="confirm">Confirm password</Label>
            <Input
              id="confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Repeat your password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
              minLength={8}
              maxLength={128}
            />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/[0.07] px-3 py-2.5 text-[12px] leading-relaxed text-danger"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            {error}
          </div>
        ) : null}

        <Button type="submit" variant="primary" className="w-full" size="lg" disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : null}
          {loading ? "Please wait…" : isLogin ? "Sign in" : "Create workspace"}
          {!loading ? <ArrowRight className="size-4" /> : null}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
          or skip setup
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <DemoButton
        label="Explore a live guest workspace"
        variant="secondary"
        size="lg"
        className="w-full"
        icon="sparkles"
      />
      <p className="mt-2.5 text-center text-[10.5px] text-faint">
        Provisions sample workflows and two weeks of run history. No account needed.
      </p>

      <p className="mt-6 text-center text-[12.5px] text-muted">
        {isLogin ? "New to Relay? " : "Already have an account? "}
        <Link
          href={isLogin ? "/signup" : "/login"}
          className="font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-lime"
        >
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>

      {isLogin ? (
        <div className="mt-6 rounded-lg border border-line bg-black/20 px-3 py-2.5 text-center">
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
            Seeded demo account
          </p>
          <p className="mt-1 font-mono text-[10.5px] text-muted">demo@relay.dev · demo1234</p>
        </div>
      ) : null}
    </div>
  );
}
