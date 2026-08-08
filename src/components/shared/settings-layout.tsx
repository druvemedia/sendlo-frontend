"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SettingsSection {
  id: string;
  label: string;
  content: React.ReactNode;
}

interface SettingsLayoutProps {
  crumb: string;
  title: string;
  description: string;
  sections: SettingsSection[];
  defaultSectionId?: string;
}

/**
 * Generic account-area shell — Settings and Billing today, Team later. Deliberately calmer than
 * `ChannelWorkspaceLayout`: plain text nav (no icon boxes, no pills row), narrower reading-width
 * content, no sticky header condense animation. Account pages should feel like Linear/Notion
 * settings, not a live workspace.
 */
export function SettingsLayout({ crumb, title, description, sections, defaultSectionId }: SettingsLayoutProps) {
  const [activeId, setActiveId] = useState(defaultSectionId ?? sections[0]?.id);
  const active = sections.find((s) => s.id === activeId) ?? sections[0];

  return (
    <div className="mx-auto max-w-[900px] px-5 pb-16 sm:px-7">
      <p className="pt-5 text-[11.5px] text-muted-foreground">{crumb}</p>
      <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[190px_1fr]">
        <nav className="flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-6 lg:flex-col lg:gap-px lg:self-start lg:overflow-visible lg:pb-0">
          {sections.map((section) => {
            const isActive = section.id === activeId;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveId(section.id)}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-left text-[13px] font-medium text-muted-foreground transition-colors",
                  "lg:rounded-lg lg:border-0 lg:border-l-2 lg:border-l-transparent lg:bg-transparent lg:px-2.5 lg:py-2",
                  isActive
                    ? "border-transparent bg-accent text-primary lg:border-l-primary lg:bg-accent lg:font-semibold"
                    : "hover:bg-secondary lg:hover:border-l-border"
                )}
              >
                {section.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 max-w-[600px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={active?.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
            >
              {active?.content}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
