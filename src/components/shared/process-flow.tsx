import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ProcessFlowNode {
  icon: LucideIcon;
  label: string;
  accent?: boolean;
}

/** A tiny illustrative process strip (e.g. "Comment posted → Sendlo → Reply sent") — explains a
 * mechanism, never implies live data. Reused by Comments, Messages, and Auto Replies. */
export function ProcessFlow({ nodes }: { nodes: ProcessFlowNode[] }) {
  return (
    <div className="flex items-center justify-center gap-3 py-5">
      {nodes.map((node, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="flex w-[78px] flex-col items-center gap-1.5 text-center">
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-xl",
                node.accent ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
              )}
            >
              <node.icon className="size-4" />
            </span>
            <span className="text-[11px] leading-tight text-muted-foreground">{node.label}</span>
          </div>
          {i < nodes.length - 1 && <ArrowRight className="size-4 shrink-0 text-muted-foreground/40" />}
        </div>
      ))}
    </div>
  );
}
