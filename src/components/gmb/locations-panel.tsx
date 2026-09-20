"use client";

import Link from "next/link";
import { MapPin, RefreshCw, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { LocationDetail } from "@/components/gmb/location-detail";
import { LocationToggleButton } from "@/components/gmb/location-toggle-button";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import { businessStatusLabel, isProfileExpired, locationTitle } from "@/lib/gmbLocation";
import type { GmbAccount } from "@/types/gmb";

/**
 * Locations for one connected Google account: the management/discovery list + drill-down. Opening a
 * location makes it the workspace's active one (`?location=` — see `useActiveGmbLocation`); the list
 * itself is always available and marks the current one. The list is a live Google discovery
 * (rate-limited) so it loads once and thereafter only re-runs from the explicit Refresh button — see
 * `useGmbLocations`.
 */
export function LocationsPanel({
  account,
  activeLocationId,
  onReconnect,
}: {
  account: GmbAccount;
  activeLocationId?: string;
  onReconnect: () => void;
}) {
  const { location: selectedId, buildHref } = useGmbParams();
  const query = useGmbLocations(account.id, { enabled: account.connected });

  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="This Google account is disconnected"
        message="Reconnect it to discover and manage its locations."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google account
          </Button>
        }
      />
    );
  }

  const locations = query.data;
  const refreshing = query.isFetching;

  // An id that isn't on this account is not a location: fall through to the list (the workspace drops the
  // stale param and says so). Nothing is opened for it.
  const selected = selectedId ? locations?.find((l) => l.id === selectedId) : undefined;
  if (selectedId && !selected && query.isPending) return <GmbLoading rows={2} label="Loading location" />;

  if (selected) {
    return (
      <LocationDetail
        // A stable key so one location's form state can never show up under another.
        key={selected.id}
        accountId={account.id}
        location={selected}
        backHref={buildHref({ location: null })}
        reviewsHref={buildHref({ section: "reviews", location: selected.id })}
        onRefresh={() => query.refetch()}
        refreshing={refreshing}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Locations</h2>
          <p className="text-xs text-muted-foreground">Read live from Google when you refresh.</p>
        </div>
        <Button variant="outline" size="sm" disabled={refreshing} onClick={() => query.refetch()}>
          <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
          {refreshing ? "Refreshing…" : "Refresh locations"}
        </Button>
      </div>

      {query.isPending && <GmbLoading rows={3} label="Loading locations" />}
      {query.isError && (
        <GmbErrorState error={query.error} onRetry={() => query.refetch()} retryLabel="Try again" />
      )}

      {locations && locations.length === 0 && !query.isError && (
        <GmbEmptyState
          icon={MapPin}
          title="No locations found for this Google account"
          message="Sendlo couldn't find any locations on this account. Check that you connected the right Google account, then refresh."
        />
      )}

      {locations && locations.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {locations.map((loc) => {
            const status = businessStatusLabel(loc.business_status);
            return (
              <li key={loc.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <Link href={buildHref({ location: loc.id })} className="min-w-0 flex-1 rounded-md hover:opacity-80">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium text-foreground">{locationTitle(loc)}</span>
                    {loc.id === activeLocationId && (
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        Current
                      </Badge>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {isProfileExpired(loc)
                      ? "Profile data needs refreshing"
                      : [loc.address, status].filter(Boolean).join(" · ") || "No address on file"}
                  </span>
                  <span className="mt-1.5 block">
                    <LocationBadges location={loc} />
                  </span>
                </Link>
                <LocationToggleButton accountId={account.id} location={loc} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
