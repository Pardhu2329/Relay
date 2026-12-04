import {
  Braces,
  Clock3,
  GitBranch,
  Globe2,
  MousePointerClick,
  Sparkles,
  Timer,
  Webhook,
} from "lucide-react";
import type { NodeType } from "@/lib/types";
import { cn } from "@/lib/utils";

const icons = {
  manualTrigger: MousePointerClick,
  webhookTrigger: Webhook,
  scheduleTrigger: Clock3,
  httpRequest: Globe2,
  transform: Braces,
  condition: GitBranch,
  ai: Sparkles,
  delay: Timer,
} satisfies Record<NodeType, typeof Globe2>;

export function NodeIcon({ type, className }: { type: NodeType; className?: string }) {
  const Icon = icons[type] ?? Braces;
  return <Icon className={cn("size-3.5", className)} />;
}
