"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

export function SettingsAppearancePanel() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Appearance</p>
      <p className="mt-0.5 text-xs text-muted-foreground">How Sendlo looks on this device.</p>

      <div className="mt-5 flex items-center justify-between">
        <div>
          <p className="text-[13.5px] font-medium">Theme</p>
          <p className="text-xs text-muted-foreground">Applies immediately, saved to this browser</p>
        </div>
      </div>

      <div className="mt-3 inline-flex rounded-xl border border-border bg-secondary p-1">
        {OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={!mounted}
            onClick={() => setTheme(opt.value)}
            className={cn(
              "rounded-lg px-4 py-2 text-[12.5px] font-semibold text-muted-foreground transition-colors",
              mounted && theme === opt.value && "bg-card text-foreground shadow-sm"
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
