"use client";

import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import type { GmbLocation } from "@/types/gmb";

/**
 * Renders a location-scoped panel only once the active location is known, using the workspace's existing
 * loading / error / empty states. The child is given the location and should be keyed by `location.id`
 * (see callers) so nothing typed or queued for one location can survive a switch to another.
 */
export function ActiveLocationGate({
  state,
  empty,
  children,
}: {
  state: ActiveGmbLocationState;
  empty: React.ReactNode;
  children: (location: GmbLocation) => React.ReactNode;
}) {
  switch (state.status) {
    case "idle":
    case "loading":
      return <GmbLoading rows={3} label="Loading locations" />;
    case "error":
      return <GmbErrorState error={state.error} onRetry={state.retry} />;
    case "empty":
      return <>{empty}</>;
    case "ready":
      return <>{children(state.active)}</>;
  }
}
