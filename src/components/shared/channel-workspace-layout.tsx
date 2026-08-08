"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface ChannelSection {
  id: string;
  label: string;
  icon: LucideIcon;
  content: React.ReactNode;
  /** Defaults to true. Disabled sections render but aren't selectable (e.g. Templates). */
  enabled?: boolean;
  badge?: string;
}

interface ChannelWorkspaceLayoutProps {
  crumb: string;
  header: React.ReactNode;
  pills?: React.ReactNode;
  sections: ChannelSection[];
  defaultSectionId?: string;
}

/**
 * Generic workspace shell reused by every connected channel (Instagram today, WhatsApp/Google
 * Reviews later): a persistent header + pills row, a left section nav (desktop) that becomes a
 * horizontal scrollable chip row on mobile, and a fade+slide section switcher.
 */
export function ChannelWorkspaceLayout({ crumb, header, pills, sections, defaultSectionId }: ChannelWorkspaceLayoutProps) {
  const [activeId, setActiveId] = useState(defaultSectionId ?? sections[0]?.id);
  const active = sections.find((s) => s.id === activeId) ?? sections[0];

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 sm:px-7">
      <p className="pt-5 text-xs text-muted-foreground">{crumb}</p>

      {header}
      {pills && <div className="flex flex-wrap gap-2 pb-1">{pills}</div>}

      <div className="mt-4 grid gap-5 lg:grid-cols-[172px_1fr]">
        <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-[92px] lg:flex-col lg:gap-0.5 lg:self-start lg:overflow-visible lg:pb-0">
          {sections.map((section) => {
            const Icon = section.icon;
            const isActive = section.id === activeId;
            const enabled = section.enabled ?? true;
            return (
              <button
                key={section.id}
                type="button"
                disabled={!enabled}
                onClick={() => enabled && setActiveId(section.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors",
                  "lg:rounded-lg lg:border-0 lg:border-l-[2.5px] lg:border-l-transparent lg:bg-transparent lg:px-2.5 lg:py-2",
                  isActive
                    ? "border-transparent bg-accent text-primary lg:border-l-primary lg:bg-accent lg:font-semibold"
                    : enabled && "hover:bg-secondary lg:hover:border-l-border",
                  !enabled && "cursor-default opacity-50"
                )}
              >
                <Icon className="size-4 shrink-0" />
                {section.label}
                {section.badge && (
                  <span className="ml-auto hidden shrink-0 rounded-full border border-border px-1.5 py-0.5 text-[9.5px] font-semibold text-muted-foreground lg:inline">
                    {section.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={active?.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {active?.content}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
