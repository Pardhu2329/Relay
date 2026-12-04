import {
  ArrowLeftRight,
  Bot,
  ChevronRight,
  Database,
  Globe2,
  Server,
  Waypoints,
} from "lucide-react";

const layers = [
  {
    icon: Waypoints,
    title: "Browser",
    subtitle: "React 19 · React Flow",
    items: ["Visual graph editor", "Node config + validation", "SSE run console"],
    tone: "text-lime border-lime/15 bg-lime/10",
  },
  {
    icon: Server,
    title: "Next.js 16",
    subtitle: "App Router · route handlers",
    items: ["Auth + ownership checks", "Zod graph validation", "Webhook ingestion"],
    tone: "text-sky border-sky/15 bg-sky/10",
  },
  {
    icon: Database,
    title: "Postgres 17",
    subtitle: "Drizzle · postgres.js",
    items: ["Workflows + graph JSON", "Queue table with SKIP LOCKED", "Run events + credentials"],
    tone: "text-violet border-violet/15 bg-violet/10",
  },
  {
    icon: Globe2,
    title: "Worker",
    subtitle: "tsx · long-running process",
    items: ["Claim + execute runs", "15s scheduler tick", "HTTP + AI nodes"],
    tone: "text-amber border-amber/15 bg-amber/10",
  },
];

export function ArchitectureDiagram() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-panel/70">
      <div className="grid gap-2 p-4 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] md:items-stretch">
        {layers.map((layer, index) => (
          <div key={layer.title} className="contents">
            <div className="rounded-lg border border-line bg-[#0a0c0d] p-3">
              <div className="flex items-center justify-between">
                <span className={`grid size-7 place-items-center rounded-md border ${layer.tone}`}>
                  <layer.icon className="size-3.5" />
                </span>
                <span className="font-mono text-[8px] text-faint">0{index + 1}</span>
              </div>
              <p className="mt-2.5 text-[11.5px] font-medium text-ink">{layer.title}</p>
              <p className="font-mono text-[8px] uppercase tracking-[0.08em] text-faint">
                {layer.subtitle}
              </p>
              <ul className="mt-2.5 space-y-1">
                {layer.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-muted"
                  >
                    <span className="mt-1 size-1 shrink-0 rounded-full bg-faint" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            {index < layers.length - 1 ? (
              <div className="hidden items-center justify-center md:flex">
                <div className="flex flex-col items-center gap-1">
                  <ArrowLeftRight className="size-3.5 text-faint" />
                  <span className="font-mono text-[7px] uppercase tracking-[0.08em] text-faint">
                    {index === 0 ? "http" : index === 1 ? "sql" : "claim"}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1 border-t border-dashed border-line bg-black/20 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
          <Bot className="size-3 text-lime" /> worker writes run_events → SSE streams them back
        </span>
        <span className="flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
          browser <ChevronRight className="size-2.5 rotate-180" /> events
        </span>
      </div>
    </div>
  );
}
