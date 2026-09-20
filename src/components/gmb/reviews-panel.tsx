"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, Star, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { ReviewDetail, REVIEW_UNAVAILABLE_MESSAGE } from "@/components/gmb/review-detail";
import { ReviewInboxItems } from "@/components/gmb/review-inbox-items";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import { GMB_REVIEWS_PAGE_SIZE, useGmbReviewSync, useGmbReviews } from "@/hooks/gmb/useGmbReviews";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { locationTitle, syncStatusLabel } from "@/lib/gmbLocation";
import { qk } from "@/lib/queryKeys";
import type { GmbAccount, GmbLocation } from "@/types/gmb";

/**
 * The Reviews section: pick a location → its reviews → open one → reply workflow. State lives in the
 * URL (`?location=&review=&page=`); nothing about a review is ever stored in the browser.
 */
export function ReviewsPanel({ account, onReconnect }: { account: GmbAccount; onReconnect: () => void }) {
  const { location: locationId, buildHref } = useGmbParams();
  const locations = useGmbLocations(account.id, { enabled: account.connected });

  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="This Google account is disconnected"
        message="Reconnect it to see and reply to its reviews."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google account
          </Button>
        }
      />
    );
  }

  if (locations.isPending) return <GmbLoading rows={3} label="Loading locations" />;
  if (locations.isError && !locations.data) return <GmbErrorState error={locations.error} onRetry={() => locations.refetch()} />;

  const list = locations.data ?? [];

  if (!locationId) {
    if (list.length === 0) {
      return (
        <GmbEmptyState
          icon={Star}
          title="No locations yet"
          message="Discover and enable a location first — its reviews will appear here."
        />
      );
    }
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Reviews</h2>
          <p className="text-xs text-muted-foreground">Choose a location to see its reviews.</p>
        </div>
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {list.map((loc) => (
            <li key={loc.id}>
              <Link
                href={buildHref({ location: loc.id })}
                className="flex flex-col gap-1.5 px-4 py-3 hover:bg-secondary/60"
              >
                <span className="truncate text-sm font-medium">{locationTitle(loc)}</span>
                <LocationBadges location={loc} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const selected = list.find((l) => l.id === locationId);
  if (!selected) {
    return (
      <div className="space-y-3">
        <Link
          href={buildHref({ location: null })}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" /> All locations
        </Link>
        <GmbEmptyState
          title="Location not found"
          message="This location isn't in your discovered list. It may have been removed, or the link is out of date."
        />
      </div>
    );
  }

  return <LocationReviews accountId={account.id} location={selected} />;
}

function LocationReviews({ accountId, location }: { accountId: string; location: GmbLocation }) {
  const qc = useQueryClient();
  const { review: reviewId, page, buildHref, go } = useGmbParams();
  // The list page isn't needed while a single review is open.
  const query = useGmbReviews(location.id, page, GMB_REVIEWS_PAGE_SIZE, { enabled: !reviewId });
  const sync = useGmbReviewSync(accountId, location.id);
  const [unavailableId, setUnavailableId] = useState<string | null>(null);

  // Opening any review dismisses a previous "no longer available" notice.
  useEffect(() => {
    if (reviewId) setUnavailableId(null);
  }, [reviewId]);

  const listHref = buildHref({ review: null });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <Link
            href={buildHref({ location: null })}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> All locations
          </Link>
          <h2 className="break-words text-[15px] font-semibold tracking-tight">{locationTitle(location)}</h2>
          <LocationBadges location={location} />
        </div>
      </div>

      <SyncBlock location={location} sync={sync} />

      {reviewId ? (
        <ReviewDetail
          key={reviewId}
          reviewId={reviewId}
          backHref={listHref}
          onUnavailable={() => {
            setUnavailableId(reviewId);
            // The list may still show the deleted review — re-read it (an unrated GET).
            void qc.invalidateQueries({ queryKey: qk.gmbReviewsAll(location.id) });
            go({ review: null });
          }}
        />
      ) : (
        <>
          {unavailableId && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm">
              <span>{REVIEW_UNAVAILABLE_MESSAGE}</span>
              <Button variant="ghost" size="xs" onClick={() => setUnavailableId(null)}>
                Dismiss
              </Button>
            </div>
          )}

          {query.isPending && <GmbLoading rows={4} label="Loading reviews" />}
          {query.isError && <GmbErrorState error={query.error} onRetry={() => query.refetch()} />}

          {query.data && query.data.items.length === 0 && !query.isError && (
            page > 1 ? (
              <GmbEmptyState
                icon={Star}
                title="No reviews on this page"
                message="There's nothing on this page any more."
                action={
                  <Link href={buildHref({ page: 1 })} className="text-sm underline">
                    Back to the first page
                  </Link>
                }
              />
            ) : (
              <GmbEmptyState
                icon={Star}
                title="No reviews yet"
                message="Once Google reviews have been synced for this location they'll show up here. You can queue a sync above."
              />
            )
          )}

          {query.data && query.data.items.length > 0 && (
            <>
              <ReviewInboxItems reviews={query.data.items} hrefForReview={(id) => buildHref({ review: id })} />
              <Pagination
                page={query.data.meta.page}
                pageSize={query.data.meta.page_size || GMB_REVIEWS_PAGE_SIZE}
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

function SyncBlock({ location, sync }: { location: GmbLocation; sync: ReturnType<typeof useGmbReviewSync> }) {
  const lastSync = formatDateTime(location.last_review_sync_at);
  const nextSync = formatDateTime(location.next_review_sync_at);
  const queueing = sync.queue.isPending;

  return (
    <section aria-labelledby="gmb-review-sync" className="space-y-2.5 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="gmb-review-sync" className="text-[13px] font-semibold">
            Review sync
          </h3>
          <p className="text-xs text-muted-foreground">
            Status: <span className="font-medium text-foreground">{syncStatusLabel(location.review_sync_status)}</span>
            {lastSync && <> · last {lastSync}</>}
            {nextSync && <> · next scheduled {nextSync}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={queueing}
            onClick={() => {
              sync.queue.reset();
              sync.queue.mutate();
            }}
          >
            {queueing ? "Queuing…" : "Sync reviews"}
          </Button>
          <Button variant="outline" size="sm" disabled={sync.checking} onClick={() => void sync.check()}>
            <RefreshCw className={sync.checking ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {sync.checking ? "Checking…" : "Check sync status"}
          </Button>
        </div>
      </div>

      {location.last_review_sync_error && (
        <p className="text-xs text-destructive">{location.last_review_sync_error}</p>
      )}
      {sync.queue.isSuccess && (
        <p role="status" className="text-xs text-muted-foreground">
          Sync queued. Reviews aren&apos;t updated yet — use “Check sync status” to see when it has run.
        </p>
      )}
      {sync.queue.isError && <ErrorBanner message={gmbErrorMessage(sync.queue.error)} />}
      {sync.checkError != null && <ErrorBanner message={gmbErrorMessage(sync.checkError)} />}
      {sync.awaiting && !sync.checking && sync.lastChecked === "PENDING" && (
        <p role="status" className="text-xs text-muted-foreground">
          Still syncing. Check again in a little while.
        </p>
      )}
    </section>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  hrefForPage,
  fetching,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefForPage: (page: number) => string;
  fetching: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const linkCls = "inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-secondary";
  const disabledCls = "inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs opacity-50";
  return (
    <nav aria-label="Reviews pagination" className="flex items-center justify-between gap-3" aria-busy={fetching}>
      {page > 1 ? (
        <Link href={hrefForPage(page - 1)} className={linkCls}>
          <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledCls}>
          <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
        </span>
      )}
      <span className="text-xs text-muted-foreground">
        Page {page} of {pages} · {total} review{total === 1 ? "" : "s"}
      </span>
      {page < pages ? (
        <Link href={hrefForPage(page + 1)} className={linkCls}>
          Next <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledCls}>
          Next <ChevronRight className="size-3.5" aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
