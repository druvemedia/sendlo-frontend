import { cn } from "@/lib/utils";

export interface ActivityItem {
  time: string;
  text: string;
}

export interface ActivityGroup {
  label: string;
  tone: "today" | "next";
  items: ActivityItem[];
}

export function ActivityTimeline({ groups }: { groups: ActivityGroup[] }) {
  return (
    <div>
      {groups.map((group) => (
        <div key={group.label}>
          <p
            className={cn(
              "mb-1.5 mt-5 text-[11px] font-semibold uppercase tracking-wider first:mt-0",
              group.tone === "today" ? "text-success" : "text-muted-foreground/70"
            )}
          >
            {group.label}
          </p>
          <div className="divide-y divide-border">
            {group.items.map((item, i) => (
              <div key={i} className={cn("flex gap-3 py-2.5", group.tone === "next" && "opacity-55")}>
                <span
                  className={cn(
                    "mt-[5px] size-2 shrink-0 rounded-full",
                    group.tone === "today" ? "bg-success" : "bg-muted-foreground/40"
                  )}
                />
                <span className="w-16 shrink-0 text-[11px] text-muted-foreground">{item.time}</span>
                <span className="text-[13px]">{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
