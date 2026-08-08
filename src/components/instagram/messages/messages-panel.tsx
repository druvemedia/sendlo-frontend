import { User, Mail, Sparkles, Check } from "lucide-react";
import { ProcessFlow } from "@/components/shared/process-flow";

const CAPABILITIES = ["Read full conversations", "Reply from here", "Track delivery status"];

export function MessagesPanel() {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-[15px] font-semibold tracking-tight">Messages</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Coming to this workspace.</p>

      <ProcessFlow
        nodes={[
          { icon: User, label: "Customer" },
          { icon: Mail, label: "Instagram DM" },
          { icon: Sparkles, label: "Sendlo", accent: true },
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
