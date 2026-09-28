"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Plus, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { Pagination } from "@/components/gmb/pagination";
import { PostSeriesDetail, SERIES_UNAVAILABLE_MESSAGE } from "@/components/gmb/post-series-detail";
import { PostSeriesFormDialog } from "@/components/gmb/post-series-form";
import { SeriesPausedReasonBadge, SeriesStatusBadge } from "@/components/gmb/post-series-status-badge";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { GMB_POST_SERIES_PAGE_SIZE, usePostSeriesList } from "@/hooks/gmb/useGmbPostSeries";
import { endConditionSummary, recurrenceSummary } from "@/lib/gmbPostSeries";
import { locationTitle } from "@/lib/gmbLocation";
import { timezoneLabel } from "@/lib/gmbTimezone";
import type { GmbAccount, GmbLocation, GmbPostSeries } from "@/types/gmb";

/**
 * The Post series section: the ACTIVE location's recurring series → create / open one → edit, pause,
 * resume, cancel, and its occurrence history. Same shape as `PostsPanel` throughout (active location
 * from the workspace header, URL-driven list/detail switch, no per-row occurrence or post fetch — the
 * list response alone is enough for every row).
 */
export function PostSeriesPanel({
  account,
  activeLocation,
  onReconnect,
}: {
  account: GmbAccount;
  activeLocation: ActiveGmbLocationState;
  onReconnect: () => void;
}) {
  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="This Google account is disconnected"
        message="Reconnect it to create recurring series."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google account
          </Button>
        }
      />
    );
  }

  return (
    <ActiveLocationGate
      state={activeLocation}
      empty={
        <GmbEmptyState
          icon={CalendarClock}
          title="No locations yet"
          message="Discover and enable a location first — its recurring series will appear here."
        />
      }
    >
      {(location) => <LocationPostSeries key={location.id} location={location} />}
    </ActiveLocationGate>
  );
}

function LocationPostSeries({ location }: { location: GmbLocation }) {
  const { series: seriesId, page, buildHref, go } = useGmbParams();
  const query = usePostSeriesList(location.id, page, GMB_POST_SERIES_PAGE_SIZE, { enabled: !seriesId });
  const [creating, setCreating] = useState(false);
  const [unavailableId, setUnavailableId] = useState<string | null>(null);

  useEffect(() => {
    if (seriesId) setUnavailableId(null);
  }, [seriesId]);

  const hrefForPost = (postId: string) => buildHref({ section: "posts", location: location.id, post: postId });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className="break-words text-[15px] font-semibold tracking-tight">{locationTitle(location)}</h2>
          <LocationBadges location={location} />
        </div>
        {!seriesId && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> Create series
          </Button>
        )}
      </div>

      {seriesId ? (
        <PostSeriesDetail
          key={seriesId}
          seriesId={seriesId}
          locationId={location.id}
          backHref={buildHref({ series: null })}
          hrefForPost={hrefForPost}
          onUnavailable={() => {
            setUnavailableId(seriesId);
            go({ series: null });
          }}
        />
      ) : (
        <>
          <PostSeriesFormDialog
            locationId={location.id}
            mode="create"
            series={null}
            open={creating}
            onOpenChange={setCreating}
            onSaved={(series) => {
              setCreating(false);
              go({ series: series.id });
            }}
          />

          {unavailableId && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
              <span>{SERIES_UNAVAILABLE_MESSAGE}</span>
              <Button variant="ghost" size="xs" onClick={() => setUnavailableId(null)}>
                Dismiss
              </Button>
            </div>
          )}

          {query.isPending && <GmbLoading rows={3} label="Loading recurring series" />}
          {query.isError && <GmbErrorState error={query.error} onRetry={() => query.refetch()} />}

          {query.data && query.data.items.length === 0 && !query.isError &&
            (page > 1 ? (
              <GmbEmptyState
                icon={CalendarClock}
                title="No series on this page"
                message="There's nothing on this page any more."
                action={
                  <Link href={buildHref({ page: 1 })} className="text-sm underline">
                    Back to the first page
                  </Link>
                }
              />
            ) : (
              <GmbEmptyState
                icon={CalendarClock}
                title="No recurring series yet"
                message="Create one to have Sendlo draft posts on a schedule — you approve every one before it publishes."
              />
            ))}

          {query.data && query.data.items.length > 0 && (
            <>
              <PostSeriesRows series={query.data.items} hrefForSeries={(id) => buildHref({ series: id })} />
              <Pagination
                label="Post series pagination"
                noun="series"
                page={query.data.meta.page}
                pageSize={query.data.meta.page_size || GMB_POST_SERIES_PAGE_SIZE}
                total={query.data.meta.total}
                hrefForPage={(p) => buildHref({ page: p })}
                fetching={query.isFetching}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

/** One row per series, built entirely from the list response — never a per-row occurrence or post
 * fetch. */
function PostSeriesRows({ series, hrefForSeries }: { series: GmbPostSeries[]; hrefForSeries: (id: string) => string }) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border">
      {series.map((s) => (
        <li key={s.id}>
          <Link href={hrefForSeries(s.id)} className="flex items-start gap-3 px-4 py-3 hover:bg-secondary/60">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium text-foreground">{recurrenceSummary(s)}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <SeriesStatusBadge status={s.status} />
                  <SeriesPausedReasonBadge reason={s.paused_reason} />
                </span>
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span>{timezoneLabel(s.time_zone)}</span>
                <span>{endConditionSummary(s)}</span>
                <span>Since {s.start_date}</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
