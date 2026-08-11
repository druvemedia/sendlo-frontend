import { Clock } from "lucide-react";

/** Persistent, non-dismissible — analytics is hourly-aggregated (a trailing 3-day recompute ending
 * yesterday), never realtime. `period=today` reads back all-zero until tomorrow's first pass. */
export function FreshnessBanner() {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-[12px] text-muted-foreground">
      <Clock className="size-3.5 shrink-0" />
      Updated hourly — not realtime. Today&apos;s activity appears starting tomorrow.
    </div>
  );
}
