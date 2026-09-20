"use client";

import { Button } from "@/components/ui/button";
import { useDisableGmbLocation, useEnableGmbLocation } from "@/hooks/gmb/useGmbLocations";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { locationTitle } from "@/lib/gmbLocation";
import type { GmbLocation } from "@/types/gmb";

/**
 * Enable / disable a location for Sendlo automation. User-initiated only, one request per click, and
 * disabled for as long as either mutation is in flight (rate-limit backstop, contract §17). The
 * server's returned location is the source of truth — nothing is applied optimistically. A failure
 * (ownership 404, rate limit 429, upstream 502) is shown inline and never retried automatically.
 */
export function LocationToggleButton({ accountId, location }: { accountId: string; location: GmbLocation }) {
  const enable = useEnableGmbLocation(accountId);
  const disable = useDisableGmbLocation(accountId);
  const pending = enable.isPending || disable.isPending;
  const error = enable.error ?? disable.error;
  const name = locationTitle(location);

  function toggle() {
    enable.reset();
    disable.reset();
    if (location.enabled) disable.mutate(location.id);
    else enable.mutate(location.id);
  }

  const label = location.enabled ? "Disable" : "Enable";
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button
        size="sm"
        variant={location.enabled ? "outline" : "default"}
        disabled={pending}
        aria-label={`${label} ${name}`}
        onClick={toggle}
      >
        {pending ? (location.enabled ? "Disabling…" : "Enabling…") : label}
      </Button>
      {error && (
        <p role="alert" className="max-w-[260px] text-xs text-destructive">
          {gmbErrorMessage(error)}
        </p>
      )}
    </div>
  );
}
