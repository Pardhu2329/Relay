"use client";

import { EyeOff, KeyRound, Loader2, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { cn, formatDate } from "@/lib/utils";

interface CredentialRecord {
  id: string;
  name: string;
  type: "bearer" | "basic" | "apiKey";
  createdAt: Date | string;
}

const typeLabels = {
  bearer: "Bearer token",
  basic: "Basic auth",
  apiKey: "API key header",
} as const;

export function CredentialsManager({ initial }: { initial: CredentialRecord[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<CredentialRecord["type"]>("bearer");
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [headerName, setHeaderName] = useState("X-API-Key");
  const [keyValue, setKeyValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CredentialRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  function reset() {
    setName("");
    setToken("");
    setUsername("");
    setPassword("");
    setHeaderName("X-API-Key");
    setKeyValue("");
    setError(null);
  }

  async function save() {
    setError(null);
    if (!name.trim()) {
      setError("Give the credential a name.");
      return;
    }
    const body =
      type === "bearer"
        ? { name, type, token }
        : type === "basic"
          ? { name, type, username, password }
          : { name, type, headerName, keyValue };

    if (
      (type === "bearer" && !token) ||
      (type === "basic" && (!username || !password)) ||
      (type === "apiKey" && !keyValue)
    ) {
      setError("Fill in the secret value.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not save the credential.");
      toast.success("Credential encrypted and saved", {
        description: "The value is never sent back to the browser.",
      });
      setOpen(false);
      reset();
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/credentials/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Could not delete the credential.");
      toast.success("Credential deleted");
      setDeleteTarget(null);
      router.refresh();
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : "Something went wrong.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: Lock,
            title: "AES-256-GCM",
            text: "Encrypted before the value reaches Postgres.",
          },
          {
            icon: EyeOff,
            title: "Write-only",
            text: "The API never returns secret material to the client.",
          },
          {
            icon: ShieldCheck,
            title: "Scoped",
            text: "Credentials are loaded per user at execution time.",
          },
        ].map((item) => (
          <div key={item.title} className="card flex items-start gap-2.5 p-3.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-violet/15 bg-violet/10 text-violet">
              <item.icon className="size-3.5" />
            </span>
            <div>
              <p className="text-[11.5px] font-medium text-ink">{item.title}</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-faint">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-xl border border-line bg-panel/60 px-4 py-3">
        <div>
          <p className="text-[12.5px] font-medium text-ink">
            {initial.length} credential{initial.length === 1 ? "" : "s"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-faint">
            Reference a credential from any HTTP node instead of pasting secrets into config.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-3.5" /> New credential
        </Button>
      </div>

      {initial.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          {initial.map((credential) => (
            <div
              key={credential.id}
              className="card flex items-center gap-3 p-4 transition-colors hover:border-line-strong"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-raised text-muted">
                <KeyRound className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[12.5px] font-medium text-ink">{credential.name}</p>
                  <Badge variant="violet" className="normal-case tracking-normal">
                    {typeLabels[credential.type]}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-[9px] text-faint">
                  added {formatDate(credential.createdAt)} · encrypted
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-faint hover:text-danger"
                onClick={() => setDeleteTarget(credential)}
                aria-label={`Delete ${credential.name}`}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<KeyRound className="size-5" />}
          title="No credentials yet"
          description="Add a bearer token, basic auth pair, or API key header. HTTP nodes can then attach it at execution time without exposing the secret in workflow JSON."
          action={
            <Button variant="primary" onClick={() => setOpen(true)}>
              <Plus className="size-4" /> Add a credential
            </Button>
          }
        />
      )}

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          reset();
        }}
        title="New credential"
        description="The secret is encrypted with AES-256-GCM before it is stored."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
              {saving ? "Encrypting…" : "Save credential"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="credential-name">Name</Label>
            <Input
              id="credential-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="GitHub API"
              maxLength={60}
            />
          </div>

          <div>
            <Label>Type</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(typeLabels) as CredentialRecord["type"][]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setType(item)}
                  className={cn(
                    "rounded-lg border px-2 py-2 text-[10.5px] transition-colors",
                    type === item
                      ? "border-lime/35 bg-lime/[0.06] text-ink"
                      : "border-line bg-black/15 text-muted hover:border-line-strong",
                  )}
                >
                  {typeLabels[item]}
                </button>
              ))}
            </div>
          </div>

          {type === "bearer" ? (
            <div>
              <Label htmlFor="token">Token</Label>
              <Input
                id="token"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="ghp_…"
                autoComplete="off"
              />
              <FieldHint>Sent as `Authorization: Bearer &lt;token&gt;`.</FieldHint>
            </div>
          ) : type === "basic" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="basic-password">Password</Label>
                <Input
                  id="basic-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="sm:col-span-2">
                <FieldHint>Encoded as an HTTP Basic authorization header.</FieldHint>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
              <div>
                <Label htmlFor="header-name">Header name</Label>
                <Input
                  id="header-name"
                  value={headerName}
                  onChange={(event) => setHeaderName(event.target.value)}
                  placeholder="X-API-Key"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="key-value">Value</Label>
                <Input
                  id="key-value"
                  type="password"
                  value={keyValue}
                  onChange={(event) => setKeyValue(event.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-line bg-black/20 px-3 py-2.5">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-lime" />
            <p className="text-[10.5px] leading-relaxed text-faint">
              The encryption key lives in{" "}
              <code className="font-mono text-muted">ENCRYPTION_KEY</code> on the server. Rotating
              it makes previously stored credentials unreadable — plan a re-entry step in
              production.
            </p>
          </div>

          {error ? (
            <p className="rounded-lg border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[11.5px] text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete credential?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed. HTTP nodes using it will fail until another credential is selected.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} disabled={deleting}>
              <Trash2 className="size-3.5" />
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-muted">
          This only removes the encrypted record. External services are not affected.
        </p>
      </Modal>
    </div>
  );
}
