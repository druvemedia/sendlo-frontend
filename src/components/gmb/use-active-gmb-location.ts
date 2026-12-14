"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import {
  forgetLocationId,
  pickActiveLocation,
  readRememberedLocationId,
  rememberLocationId,
  uniqueLocations,
  type ActiveLocationSource,
} from "@/lib/gmbActiveLocation";
import type { GmbAccount, GmbLocation } from "@/types/gmb";

export type ActiveGmbLocationState =
  /** No account to resolve against, or it is disconnected — nothing is fetched. */
  | { status: "idle" }
  | { status: "loading" }
  /** Discovery failed and there is no cached list to fall back on. */
  | { status: "error"; error: unknown; retry: () => void }
  /** Discovery succeeded and found nothing. */
  | { status: "empty" }
  | { status: "ready"; active: GmbLocation; locations: GmbLocation[]; source: ActiveLocationSource };

export type ActiveGmbLocation = ActiveGmbLocationState & {
  /** Makes `id` the active location. Ignored unless `id` belongs to this account's fetched list. */
  select: (id: string) => void;
  /** A `?location=` from the URL was not on this account, so another location was opened instead. */
  staleLink: boolean;
  dismissStaleLink: () => void;
};

/**
 * The ONE place that decides which location the `/gmb` workspace is working in. It adds no store: the URL
 * (`?location=`) stays the source of truth, on top of the existing `useGmbLocations` cache and
 * `useGmbParams`. Resolution order, each candidate checked against THIS account's fetched list:
 *
 *   1. `?location=<id>`
 *   2. the location last used with this Google account (in-session memory, mirrored to localStorage)
 *   3. the first enabled, non-expired location — otherwise the first location
 *
 * Reviews and Posts always carry the resolved id in the URL (a stale or missing one is replaced); the
 * Locations tab keeps its management list and only drops an id that isn't on the account. Only the
 * location id is ever stored — never a location object, review, post or reply.
 */
export function useActiveGmbLocation(account: GmbAccount | undefined): ActiveGmbLocation {
  const accountId = account?.id;
  const connected = account?.connected ?? false;
  const query = useGmbLocations(accountId, { enabled: connected });
  const { account: urlAccount, section, location: urlId, audit: urlAudit, go } = useGmbParams();

  // In-session memory per account. localStorage alone would let a blocked/full store silently swap the
  // location on the next tab change; the ref keeps the choice for as long as the workspace is mounted.
  const memory = useRef<Record<string, string>>({});
  const [staleFor, setStaleFor] = useState<string | null>(null);

  const list = query.data;
  const locations = useMemo(() => uniqueLocations(list ?? []), [list]);

  const resolved = useMemo(() => {
    if (!accountId || !connected || locations.length === 0) return null;
    const rememberedId = memory.current[accountId] ?? readRememberedLocationId(accountId);
    return pickActiveLocation(locations, { urlId, rememberedId });
  }, [accountId, connected, locations, urlId]);

  const activeId = resolved?.location.id;
  const source = resolved?.source;

  // Remember the location the workspace is actually on: a valid `?location=` (a switch, a link, or a default
  // that has just been written into the URL). A location that merely resolved from memory or as the default,
  // and isn't in the URL yet, is not written. A stored id that is no longer on the account is dropped.
  useEffect(() => {
    if (!accountId || !activeId) return;
    if (source === "url") {
      memory.current[accountId] = activeId;
      rememberLocationId(accountId, activeId);
      return;
    }
    const stored = memory.current[accountId] ?? readRememberedLocationId(accountId);
    if (stored && !locations.some((l) => l.id === stored)) {
      delete memory.current[accountId];
      forgetLocationId(accountId);
    }
  }, [accountId, activeId, source, locations]);

  // Keep the URL canonical once the account itself is canonical (the workspace fixes `?account=` first).
  useEffect(() => {
    if (!accountId || !activeId || urlAccount !== accountId) return;
    const urlInvalid = !!urlId && !locations.some((l) => l.id === urlId);
    if (section === "reviews" || section === "posts" || section === "photos" || section === "audit") {
      if (urlId !== activeId) {
        if (urlInvalid) setStaleFor(accountId);
        // An open audit is kept through canonicalisation (a link may carry `?audit=` without `?location=`);
        // the audit panel itself checks the audit belongs to the resolved location.
        go(section === "audit" && urlAudit ? { location: activeId, audit: urlAudit } : { location: activeId });
      }
    } else if (section === "locations" && urlInvalid) {
      // The list is this tab's home — don't open a detail nobody asked for.
      setStaleFor(accountId);
      go({ location: null });
    }
  }, [accountId, activeId, urlAccount, urlId, urlAudit, section, locations, go]);

  const select = useCallback(
    (id: string) => {
      if (!accountId || !locations.some((l) => l.id === id)) return;
      memory.current[accountId] = id;
      rememberLocationId(accountId, id);
      setStaleFor(null);
      // buildHref clears the open review, post and page whenever the location changes.
      go({ location: id });
    },
    [accountId, locations, go],
  );

  const shared = {
    select,
    staleLink: !!accountId && staleFor === accountId,
    dismissStaleLink: () => setStaleFor(null),
  };

  if (!account || !connected) return { status: "idle", ...shared };
  if (list === undefined) {
    return query.isError
      ? { status: "error", error: query.error, retry: () => void query.refetch(), ...shared }
      : { status: "loading", ...shared };
  }
  if (!resolved) return { status: "empty", ...shared };
  return { status: "ready", active: resolved.location, locations, source: resolved.source, ...shared };
}
