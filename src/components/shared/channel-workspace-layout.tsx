"use client";

import { useEffect, useState } from "react";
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
  /** Optional — fired when the user picks a section, so a caller can mirror the choice into the
   * URL (`?section=`). Backward-compatible: omitted by Instagram, used by `/reviews` which keeps
   * its whole workspace state in the query string (PLAN §14.2). */
  onSectionChange?: (id: string) => void;
  /** Defaults to "sidebar" (a left rail on desktop, a horizontal chip row on mobile). "tabs" keeps
   * the nav horizontal at every breakpoint and drops the side rail — a better fit for a channel with
   * few, flat sections than a 172px rail built for six-plus items. */
  navStyle?: "sidebar" | "tabs";
  /** Optional accessible name for the section nav, so it is distinguishable from the app sidebar's own
   * `<nav>` landmark. Omitted by callers that haven't opted in — their markup is unchanged. */
  navLabel?: string;
}

/**
 * Generic workspace shell reused by every connected channel (Instagram today, WhatsApp/Google
 * Reviews later): a persistent header + pills row, a section nav, and a fade+slide section switcher.
 */
export function ChannelWorkspaceLayout({ crumb, header, pills, sections, defaultSectionId, onSectionChange, navStyle = "sidebar", navLabel }: ChannelWorkspaceLayoutProps) {
  const [activeId, setActiveId] = useState(defaultSectionId ?? sections[0]?.id);
  const active = sections.find((s) => s.id === activeId) ?? sections[0];

  // Re-sync if the caller's requested section changes after mount (e.g. a Link to `?section=x`
  // clicked while already on this page) — the initial useState only runs once on mount otherwise.
  useEffect(() => {
    if (defaultSectionId) setActiveId(defaultSectionId);
  }, [defaultSectionId]);

  const tabs = navStyle === "tabs";

  return (
    <div className="mx-auto max-w-[1080px] px-5 pb-16 sm:px-7">
      <p className="pt-5 text-xs text-muted-foreground">{crumb}</p>

      {header}
      {pills && <div className="flex flex-wrap gap-2 pb-1">{pills}</div>}

      <div className={cn("mt-4", tabs ? "flex flex-col gap-5" : "grid gap-5 lg:grid-cols-[172px_1fr]")}>
        <nav
          aria-label={navLabel}
          className={cn(
            "flex gap-1.5 overflow-x-auto pb-1",
            tabs
              // `w-fit` lets the pill hug its tabs on wide screens; `max-w-full` stops it
              // growing past the viewport on narrow ones (it's an `overflow-x-auto` scroll
              // container, so without the cap its `fit-content` width becomes `max-content`
              // and forces a horizontal page scroll / mobile layout-viewport zoom).
              ? "w-fit max-w-full rounded-xl bg-secondary p-1"
              : "lg:sticky lg:top-[92px] lg:flex-col lg:gap-0.5 lg:self-start lg:overflow-visible lg:pb-0"
          )}
        >
          {sections.map((section) => {
            const Icon = section.icon;
            const isActive = section.id === activeId;
            const enabled = section.enabled ?? true;
            return (
              <button
                key={section.id}
                type="button"
                disabled={!enabled}
                onClick={() => {
                  if (!enabled) return;
                  setActiveId(section.id);
                  onSectionChange?.(section.id);
                }}
                className={cn(
                  "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors",
                  tabs
                    ? "rounded-lg border-0 bg-transparent px-3.5 py-2"
                    : "lg:rounded-lg lg:border-0 lg:border-l-[2.5px] lg:border-l-transparent lg:bg-transparent lg:px-2.5 lg:py-2",
                  isActive
                    ? cn("border-transparent bg-accent text-primary", !tabs && "lg:border-l-primary lg:bg-accent lg:font-semibold", tabs && "font-semibold shadow-sm")
                    : enabled && (tabs ? "hover:bg-card/60" : "hover:bg-secondary lg:hover:border-l-border"),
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
