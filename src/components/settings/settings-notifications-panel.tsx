"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotificationPreferences } from "@/hooks/notification/useNotificationPreferences";
import { useUpdateNotificationPreferences } from "@/hooks/notification/useUpdateNotificationPreferences";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { cn } from "@/lib/utils";

const CHANNEL_LABELS: Record<string, { label: string; hint: string }> = {
  email: { label: "Email", hint: "Sent to your account email address" },
  push: { label: "Push", hint: "Browser/app push notifications" },
  in_app: { label: "In-app", hint: "Shown in the notification bell above" },
};

function Toggle({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "relative h-5 w-8.5 shrink-0 rounded-full border transition-colors disabled:opacity-50",
        on ? "border-primary bg-primary" : "border-input bg-secondary"
      )}
    >
      <span className={cn("absolute top-0.5 size-3.5 rounded-full bg-white transition-all", on ? "left-4" : "left-0.5")} />
    </button>
  );
}

export function SettingsNotificationsPanel() {
  const { data: prefs, isLoading, isError, error, refetch } = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Notifications</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Choose which optional notifications you receive, and where.</p>

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError || !prefs ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load notification preferences."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-border">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">Marketing &amp; product updates</p>
              <p className="text-xs text-muted-foreground">Tips, new features, and occasional offers</p>
            </div>
            <Toggle
              on={prefs.marketing_opt_in}
              disabled={update.isPending}
              onToggle={() => update.mutate({ marketing_opt_in: !prefs.marketing_opt_in })}
            />
          </div>

          {Object.entries(prefs.optional_channels).map(([channel, enabled]) => {
            const meta = CHANNEL_LABELS[channel] ?? { label: channel, hint: "" };
            return (
              <div key={channel} className="flex items-center justify-between py-3.5">
                <div>
                  <p className="text-[13.5px] font-medium">{meta.label}</p>
                  {meta.hint && <p className="text-xs text-muted-foreground">{meta.hint}</p>}
                </div>
                <Toggle
                  on={enabled}
                  disabled={update.isPending}
                  onToggle={() =>
                    update.mutate({ optional_channels: { ...prefs.optional_channels, [channel]: !enabled } })
                  }
                />
              </div>
            );
          })}

          <p className="pt-3.5 text-[11px] leading-relaxed text-muted-foreground">
            Account-critical alerts — like a workflow failing — always reach you and can&apos;t be turned off here.
          </p>
        </div>
      )}
    </div>
  );
}
