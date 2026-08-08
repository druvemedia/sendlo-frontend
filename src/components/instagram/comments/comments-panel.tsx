import { MessageSquare, Reply, Sparkles, Check } from "lucide-react";
import { ProcessFlow } from "@/components/shared/process-flow";

const CAPABILITIES = ["Read every comment", "Reply manually", "Filter by status", "See what was auto-replied"];

export function CommentsPanel() {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-[15px] font-semibold tracking-tight">Comments</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Coming to this workspace.</p>

      <ProcessFlow
        nodes={[
          { icon: MessageSquare, label: "Comment posted" },
          { icon: Sparkles, label: "Sendlo", accent: true },
          { icon: Reply, label: "Reply sent" },
        ]}
      />

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CAPABILITIES.map((cap) => (
          <li key={cap} className="flex items-center gap-2 text-[13px]">
            <Check className="size-3.5 shrink-0 text-success" strokeWidth={3} />
            {cap}
          </li>
        ))}
      </ul>
    </div>
  );
}
