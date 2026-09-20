"use client";

import { MoreHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ChannelHeaderStat {
  label: string;
  value: string;
  soon?: boolean;
  /** For text values like "4 days ago" rather than a short number — renders smaller so a long
   * phrase doesn't inherit the large tabular-numeral styling meant for stats like follower counts. */
  compact?: boolean;
}

export interface ChannelHeaderAction {
  label: string;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

interface ChannelHeaderProps {
  avatar: React.ReactNode;
  title: React.ReactNode;
  statusBadge?: React.ReactNode;
  /** Usually a string; a node lets a channel put a small control (e.g. an account switcher) on this line. */
  subtitle?: React.ReactNode;
  stats?: ChannelHeaderStat[];
  actions?: ChannelHeaderAction[];
  /** A single prominent button shown instead of the ⋯ menu — e.g. "Connect Instagram" before
   * there's anything to manage yet. */
  primaryAction?: { label: string; onClick: () => void; pending?: boolean };
}

/** Generic connected-channel header — Instagram today, WhatsApp/Google Reviews reuse unchanged. */
export function ChannelHeader({
  avatar,
  title,
  statusBadge,
  subtitle,
  stats = [],
  actions = [],
  primaryAction,
}: ChannelHeaderProps) {
  return (
    <div className="pb-3 pt-4">
      <div className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(17,24,39,0.03),0_8px_20px_rgba(17,24,39,0.04)]">
        <div className="shrink-0">{avatar}</div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-[16.5px] font-semibold tracking-tight">{title}</h1>
            {statusBadge}
          </div>
          {subtitle && <div className="mt-0.5 text-xs text-muted-foreground">{subtitle}</div>}
          {stats.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-2.5">
              {stats.map((s) => (
                <div key={s.label} className="min-w-[92px] rounded-xl border border-border px-3.5 py-2.5">
                  <div
                    className={cn(
                      s.compact ? "text-[13px] font-semibold" : "text-[17px] font-semibold tabular-nums",
                      s.soon && "text-muted-foreground/60"
                    )}
                  >
                    {s.value}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {primaryAction && (
          <Button size="sm" disabled={primaryAction.pending} onClick={primaryAction.onClick}>
            {primaryAction.label}
          </Button>
        )}

        {!primaryAction && actions.length > 0 && (
          <Popover>
            <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Channel actions" />}>
              <MoreHorizontal className="size-4" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-48">
              {actions.map((a) => (
                <button
                  key={a.label}
                  onClick={a.onClick}
                  disabled={a.disabled}
                  className={cn(
                    "w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors disabled:opacity-50",
                    a.destructive ? "text-destructive hover:bg-destructive/10" : "hover:bg-secondary"
                  )}
                >
                  {a.label}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}
