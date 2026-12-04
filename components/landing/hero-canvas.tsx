import { ArrowRight, Check, GitBranch, Send, Sparkles, Webhook } from "lucide-react";
import { cn } from "@/lib/utils";

function MiniNode({
  icon,
  type,
  name,
  meta,
  accent,
  className,
  handles,
  status = "idle",
}: {
  icon: React.ReactNode;
  type: string;
  name: string;
  meta: string;
  accent: string;
  className?: string;
  handles?: boolean;
  status?: "idle" | "ok" | "running";
}) {
  return (
    <div
      className={cn(
        "relative w-full min-w-0 rounded-xl border border-line bg-[#101316]/95 p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] backdrop-blur",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className="grid size-6 shrink-0 place-items-center rounded-md border"
          style={{ color: accent, borderColor: `${accent}30`, background: `${accent}12` }}
        >
          {icon}
        </span>
        <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.1em] text-faint">
          {status === "ok" ? (
            <>
              <Check className="size-2.5 text-success" /> ok
            </>
          ) : status === "running" ? (
            <>
              <span className="size-1.5 rounded-full bg-lime pulse-dot" /> live
            </>
          ) : (
            type
          )}
        </span>
      </div>
      <p className="mt-2 truncate text-[11px] font-medium leading-tight text-ink">{name}</p>
      <p className="mt-0.5 truncate font-mono text-[8px] text-faint">{meta}</p>

      {handles ? (
        <>
          <span className="absolute -right-[4.5px] top-[35%] size-2 rounded-full border border-[#5c6661] bg-canvas" />
          <span className="absolute -right-[4.5px] top-[68%] size-2 rounded-full border border-[#5c6661] bg-canvas" />
          <span className="absolute -right-3 top-[24%] font-mono text-[7px] text-faint">T</span>
          <span className="absolute -right-3 top-[57%] font-mono text-[7px] text-faint">F</span>
        </>
      ) : (
        <span className="absolute -right-[4.5px] top-1/2 size-2 -translate-y-1/2 rounded-full border border-[#5c6661] bg-canvas" />
      )}
      <span className="absolute -left-[4.5px] top-1/2 size-2 -translate-y-1/2 rounded-full border border-[#5c6661] bg-canvas" />
    </div>
  );
}

export function HeroCanvas() {
  return (
    <div className="relative mx-auto w-full max-w-[700px]">
      <div className="absolute -inset-8 rounded-[36px] bg-[radial-gradient(ellipse_at_center,rgba(201,242,107,0.10),transparent_65%)] blur-2xl" />

      <div className="relative overflow-hidden rounded-2xl border border-line-strong/80 bg-[#0b0d0f] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.85)]">
        <div className="flex items-center justify-between border-b border-line bg-[#0e1113] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex gap-1.5">
              <span className="size-2 rounded-full bg-[#3a4147]" />
              <span className="size-2 rounded-full bg-[#3a4147]" />
              <span className="size-2 rounded-full bg-[#3a4147]" />
            </div>
            <span className="font-mono text-[9.5px] text-faint">relay / lead-router</span>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-success/20 bg-success/10 px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-success">
            <span className="size-1.5 rounded-full bg-success pulse-dot" /> active
          </span>
        </div>

        <div className="relative hidden h-[438px] overflow-hidden bg-dots sm:block">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_40%,rgba(201,242,107,0.055),transparent_55%),radial-gradient(ellipse_at_80%_70%,rgba(184,161,255,0.05),transparent_50%)]" />

          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            <path
              d="M23 50 C25 50 25 50 27 50"
              stroke="rgba(201,242,107,0.4)"
              strokeWidth="0.35"
              fill="none"
              className="flow-line"
            />
            <path
              d="M48 47 C50 47 49 26 51 26"
              stroke="#4b555b"
              strokeWidth="0.3"
              strokeDasharray="1.2 1.4"
              fill="none"
            />
            <path
              d="M48 53 C50 53 49 74 51 74"
              stroke="#4b555b"
              strokeWidth="0.3"
              strokeDasharray="1.2 1.4"
              fill="none"
            />
            <path
              d="M73 26 C75 26 74 45 76 45"
              stroke="#4b555b"
              strokeWidth="0.3"
              strokeDasharray="1.2 1.4"
              fill="none"
            />
            <path
              d="M73 74 C75 74 74 55 76 55"
              stroke="#4b555b"
              strokeWidth="0.3"
              strokeDasharray="1.2 1.4"
              fill="none"
            />
          </svg>

          <div className="relative grid h-full grid-cols-4 grid-rows-3 gap-1.5 p-3">
            <div className="col-start-1 row-start-2 self-center">
              <MiniNode
                icon={<Webhook className="size-3.5" />}
                type="webhook"
                name="New lead received"
                meta="POST /webhooks/9f2a…"
                accent="#7dd3fc"
                status="ok"
              />
            </div>
            <div className="col-start-2 row-start-2 self-center">
              <MiniNode
                icon={<GitBranch className="size-3.5" />}
                type="condition"
                name="Score ≥ 70?"
                meta="input.score >= 70"
                accent="#f472b6"
                handles
                status="running"
              />
            </div>
            <div className="col-start-3 row-start-1 self-center">
              <MiniNode
                icon={<Sparkles className="size-3.5" />}
                type="ai"
                name="Qualify lead"
                meta="gpt-4o-mini · 812ms"
                accent="#b8a1ff"
                status="ok"
              />
            </div>
            <div className="col-start-3 row-start-3 self-center">
              <MiniNode
                icon={<Send className="size-3.5" />}
                type="code"
                name="Tag for nurture"
                meta="segment = 'nurture'"
                accent="#fbbf24"
              />
            </div>
            <div className="col-start-4 row-start-2 self-center">
              <MiniNode
                icon={<Send className="size-3.5" />}
                type="http"
                name="Sync to CRM"
                meta="POST · 200 OK · 184ms"
                accent="#93c5fd"
                status="ok"
              />
            </div>
          </div>

          <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-line bg-panel/95 px-2.5 py-2 shadow-xl">
            <span className="grid size-5 place-items-center rounded-full bg-success/15 text-success">
              <Check className="size-3" />
            </span>
            <div>
              <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                run #482
              </p>
              <p className="text-[10px] text-ink">5/5 steps · 1.42s</p>
            </div>
          </div>

          <div className="absolute right-4 top-4 rounded-lg border border-amber/20 bg-amber/[0.07] px-2.5 py-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-amber">
            retry 2 / 3
          </div>
        </div>

        <div className="space-y-2.5 p-4 sm:hidden">
          {[
            {
              icon: <Webhook className="size-3.5" />,
              label: "New lead received",
              meta: "webhook · ok",
            },
            {
              icon: <GitBranch className="size-3.5" />,
              label: "Score ≥ 70?",
              meta: "condition · true",
            },
            { icon: <Sparkles className="size-3.5" />, label: "Qualify lead", meta: "ai · 812ms" },
            { icon: <Send className="size-3.5" />, label: "Sync to CRM", meta: "http · 200 OK" },
          ].map((node, index) => (
            <div key={node.label} className="flex items-center gap-3">
              <div className="flex flex-col items-center self-stretch">
                <span className="grid size-7 place-items-center rounded-md border border-line bg-raised text-lime">
                  {node.icon}
                </span>
                {index < 3 ? <span className="w-px flex-1 bg-line" /> : null}
              </div>
              <div className="flex flex-1 items-center justify-between rounded-lg border border-line bg-panel px-3 py-2">
                <span className="text-[11.5px] text-ink">{node.label}</span>
                <span className="font-mono text-[8px] text-faint">{node.meta}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-[#0c0f11] px-4 py-2">
          <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
            SSE · execution trail live
          </span>
          <span className="flex items-center gap-1 font-mono text-[8.5px] text-faint">
            worker 1 <ArrowRight className="size-2.5" /> Postgres
          </span>
        </div>
      </div>

      <div className="absolute -right-3 -top-3 hidden rounded-lg border border-line bg-panel px-3 py-2 shadow-2xl md:block">
        <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-faint">Queue</p>
        <p className="mt-0.5 text-[10.5px] text-ink">0 waiting · 2 workers</p>
      </div>
    </div>
  );
}
