import Link from "next/link";
import { Logo } from "./logo";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Live demo", href: "/login" },
    ],
  },
  {
    title: "Engineering",
    links: [
      { label: "Architecture notes", href: "/architecture" },
      { label: "Under the hood", href: "/#under-the-hood" },
      { label: "Execution engine", href: "/architecture#execution" },
    ],
  },
  {
    title: "Stack",
    links: [
      { label: "Next.js 16", href: "https://nextjs.org" },
      { label: "Postgres + Drizzle", href: "https://orm.drizzle.team" },
      { label: "React Flow", href: "https://reactflow.dev" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-muted">
              A visual workflow studio with a Postgres-backed execution engine. Built to make every
              step observable.
            </p>
            <p className="mono-label mt-5">Made with Next.js, Postgres, and retries</p>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <p className="mono-label">{column.title}</p>
              <ul className="mt-3.5 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-[12.5px] text-muted transition-colors hover:text-ink"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[11.5px] text-faint sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Relay. Open-source portfolio project.</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em]">
            Postgres is the only queue you need
          </p>
        </div>
      </div>
    </footer>
  );
}
