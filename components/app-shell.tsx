"use client";

import {
  ArrowUpRight,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Plus,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn, initials } from "@/lib/utils";
import { Logo } from "./logo";
import { Button, buttonVariants } from "./ui/button";

const primaryNav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/workflows", label: "Workflows", icon: Workflow },
  { href: "/runs", label: "Runs", icon: History },
  { href: "/credentials", label: "Credentials", icon: KeyRound },
];

const resourceNav = [
  { href: "/architecture", label: "Architecture", icon: Network, external: true },
];

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  external,
  onClick,
}: {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  active: boolean;
  external?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] transition-all",
        active
          ? "bg-white/[0.055] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]"
          : "text-muted hover:bg-white/[0.035] hover:text-ink",
      )}
    >
      <Icon
        className={cn(
          "size-3.5 shrink-0",
          active ? "text-lime" : "text-faint transition-colors group-hover:text-muted",
        )}
      />
      <span className="flex-1">{label}</span>
      {external ? <ArrowUpRight className="size-3 text-faint" /> : null}
      {active ? <span className="size-1.5 rounded-full bg-lime" /> : null}
    </Link>
  );
}

export function AppShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the drawer when the route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-15 items-center px-5">
        <Logo />
      </div>

      <div className="px-3 pt-2">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-black/20 px-2.5 py-2">
          <span className="grid size-5 place-items-center rounded bg-white/[0.06] text-[9px] font-semibold text-muted">
            {initials(user.name).slice(0, 1) || "W"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] text-ink">Personal workspace</p>
            <p className="truncate font-mono text-[8.5px] text-faint">free · local</p>
          </div>
          <span className="size-1.5 rounded-full bg-lime" />
        </div>

        <Link
          href="/workflows?new=1"
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "mb-5 w-full",
          })}
        >
          <Plus className="size-3.5" /> New workflow
        </Link>

        <p className="mono-label mb-2 px-2.5">Workspace</p>
        <nav className="space-y-0.5">
          {primaryNav.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={
                item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`)
              }
            />
          ))}
        </nav>

        <p className="mono-label mb-2 mt-6 px-2.5">Resources</p>
        <nav className="space-y-0.5">
          {resourceNav.map((item) => (
            <NavLink key={item.href} {...item} active={pathname === item.href} />
          ))}
        </nav>
      </div>

      <div className="mt-auto p-3 pb-5">
        <div className="rounded-lg border border-line bg-black/20 p-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-lime/20 bg-lime/10 text-[11px] font-semibold text-lime">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11.5px] font-medium text-ink">{user.name}</p>
              <p className="truncate font-mono text-[9px] text-faint">{user.email}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-faint hover:text-ink"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="size-3.5" />
            </Button>
          </div>
        </div>
        <p className="mt-2.5 flex items-center justify-between px-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
          <span>Relay v1.0</span>
          <span className="flex items-center gap-1">
            <span className="size-1 rounded-full bg-success" /> online
          </span>
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-line bg-panel/70 lg:block">
        {sidebar}
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur-xl lg:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <Link
            href="/workflows?new=1"
            className={buttonVariants({ variant: "primary", size: "icon" })}
            aria-label="New workflow"
          >
            <Plus className="size-4" />
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </Button>
        </div>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="absolute inset-y-0 left-0 w-[270px] border-r border-line bg-panel shadow-2xl animate-rise">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-3 top-3.5 z-10"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </Button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <main className="lg:pl-[248px]">
        <div className="mx-auto min-h-screen max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
