"use client";

import { useId, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotificationPreferences } from "@/hooks/notification/useNotificationPreferences";
import { useUpdateNotificationPreferences } from "@/hooks/notification/useUpdateNotificationPreferences";
import { preferencesInclude } from "@/lib/notifications";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { cn } from "@/lib/utils";
import type { NotificationPreferencesUpdateInput } from "@/types/notification";

/** The optional channels that reach a website user. The backend also stores `push`, but the website has no push. */
const CHANNELS = [
  { key: "email", label: "Email", hint: "Sent to your account email address, including when a workflow fails" },
  { key: "in_app", label: "Other in-app notifications", hint: "Everything else shown in the notification bell" },
] as const;

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "ACCOUNT_RESTRICTED") return "This account is being deleted, so preferences can't be changed.";
    if (error.code === "TEMPORARILY_UNAVAILABLE" || error.status === 0 || error.status >= 500) {
      return "We couldn't save your change. Please try again.";
    }
    return getDisplayMessage(error);
  }
  return "We couldn't confirm your change was saved. Please try again.";
}

function PreferenceRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}

/** `busy` keeps the switch focusable (a disabled button drops keyboard focus); the panel ignores clicks meanwhile. */
function Toggle({ label, hint, on, busy, onToggle }: {
  label: string;
  hint: string;
  on: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const hintId = useId();
  return (
    <>
      <span id={hintId} hidden>
        {hint}
      </span>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-describedby={hintId}
        aria-checked={on}
        aria-disabled={busy || undefined}
        onClick={onToggle}
        className={cn(
          "relative h-5 w-8.5 shrink-0 rounded-full border outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:opacity-50",
          on ? "border-primary bg-primary" : "border-input bg-secondary",
        )}
      >
        <span className={cn("absolute top-0.5 size-3.5 rounded-full bg-white transition-all", on ? "left-4" : "left-0.5")} />
      </button>
    </>
  );
}

export function SettingsNotificationsPanel() {
  const { data: prefs, isLoading, error, refetch } = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  // `isPending` only shows after the next render; this also stops a second click before that.
  const saving = useRef(false);

  function save(input: NotificationPreferencesUpdateInput) {
    if (saving.current) return;
    saving.current = true;
    update.mutate(input, {
      onSettled: () => {
        saving.current = false;
      },
    });
  }

  // While saving, the switch shows the value on its way; a failed save falls back to what the backend has.
  const pending = update.isPending ? update.variables : undefined;
  // A save whose answer was lost may still have been stored: the preferences read afterwards then show it.
  const stored = update.isSuccess || (update.isError && preferencesInclude(prefs, update.variables));
  const failed = update.isError && !stored;

  return (
    <div data-testid="notification-preferences" className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Notifications</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Choose which optional notifications you receive, and where.</p>

      {isLoading ? (
        <div role="status" aria-label="Loading notification preferences">
          <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" aria-hidden />
        </div>
      ) : !prefs ? (
        <div role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load notification preferences."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-4 divide-y divide-border">
            <PreferenceRow label="Workflow failure alerts" hint="Shown in the notification bell when an automation stops working">
              <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-secondary-foreground">
                Always on
              </span>
            </PreferenceRow>

            {CHANNELS.map(({ key, label, hint }) => {
              // A channel the backend does not list counts as on there, too.
              const on = pending?.optional_channels?.[key] ?? prefs.optional_channels?.[key] ?? true;
              return (
                <PreferenceRow key={key} label={label} hint={hint}>
                  <Toggle
                    label={label}
                    hint={hint}
                    on={on}
                    busy={update.isPending}
                    // Only the changed channel: the backend merges, so a change made elsewhere is not undone.
                    onToggle={() => save({ optional_channels: { [key]: !on } })}
                  />
                </PreferenceRow>
              );
            })}

            <PreferenceRow label="Marketing & product updates" hint="Tips, new features, and occasional offers">
              <Toggle
                label="Marketing & product updates"
                hint="Tips, new features, and occasional offers"
                on={pending?.marketing_opt_in ?? prefs.marketing_opt_in}
                busy={update.isPending}
                onToggle={() => save({ marketing_opt_in: !prefs.marketing_opt_in })}
              />
            </PreferenceRow>
          </div>

          <p role="status" className="min-h-5 pt-1 text-[12px] text-muted-foreground">
            {update.isPending ? "Saving…" : stored ? "Saved" : ""}
          </p>
          {failed && (
            <div role="alert" className="mt-1 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
              {saveErrorMessage(update.error)}
              <Button variant="outline" size="sm" className="mt-3 block" onClick={() => save(update.variables)}>
                Try again
              </Button>
            </div>
          )}

          <p className="pt-2 text-[11px] leading-relaxed text-muted-foreground">
            Workflow failure alerts in the bell, and a few essential account and billing messages, can&apos;t be turned off here.
          </p>
        </>
      )}
    </div>
  );
}
