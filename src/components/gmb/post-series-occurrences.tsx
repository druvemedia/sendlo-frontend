"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ErrorBanner } from "@/components/shared/error-banner";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { OccurrenceStatusBadge } from "@/components/gmb/post-series-status-badge";
import { useSeriesOccurrences, useSkipOccurrence, GMB_SERIES_OCCURRENCES_PAGE_SIZE } from "@/hooks/gmb/useGmbPostSeries";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { canSkipOccurrence, occurrenceFailureText } from "@/lib/gmbPostSeries";
import type { GmbPostSeriesOccurrence } from "@/types/gmb";

/**
 * The occurrence-history table on a series' detail page. Local, ephemeral pagination state — NOT synced
 * to the URL (unlike the top-level posts/reviews/series lists) since it's a nested, secondary view; a
 * page refresh simply returns to page 1. Deliberately never fetches a post per row (a `post_id` becomes
 * a plain link into the EXISTING post detail route — contract: no occurrence detail route, no per-row
 * fetch, per the phase brief's explicit "no N+1" requirement).
 */
export function PostSeriesOccurrences({ seriesId, hrefForPost }: { seriesId: string; hrefForPost: (postId: string) => string }) {
  const [page, setPage] = useState(1);
  const query = useSeriesOccurrences(seriesId, page);
  const skip = useSkipOccurrence(seriesId);
  const [skippingId, setSkippingId] = useState<string | null>(null);

  if (query.isPending) return <GmbLoading rows={3} label="Loading occurrence history" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  const items = query.data.items;
  const total = query.data.meta.total;
  const pages = Math.max(1, Math.ceil(total / GMB_SERIES_OCCURRENCES_PAGE_SIZE));

  async function onSkip(occurrence: GmbPostSeriesOccurrence) {
    setSkippingId(occurrence.id);
    try {
      await skip.mutateAsync(occurrence.id);
    } catch {
      /* the mutation's own error state below shows it; nothing else to do here */
    } finally {
      setSkippingId(null);
    }
  }

  return (
    <div className="space-y-3">
      {skip.isError && <ErrorBanner message={gmbErrorMessage(skip.error)} />}

      {items.length === 0 ? (
        <GmbEmptyState title="No occurrences yet" message="This series hasn't generated any drafts yet." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <Table scrollLabel="Occurrence history">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Post</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((occ) => {
                const failureText = occurrenceFailureText(occ);
                return (
                  <TableRow key={occ.id}>
                    <TableCell className="whitespace-nowrap">{occ.occurrence_date}</TableCell>
                    <TableCell>
                      <OccurrenceStatusBadge status={occ.status} />
                      {failureText && (
                        // wraps (the cell itself is nowrap) so a longer explanation never forces a scroll on mobile
                        <p className="mt-1 min-w-48 max-w-xs whitespace-normal text-xs text-destructive">{failureText}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {occ.post_id ? (
                        <Link href={hrefForPost(occ.post_id)} className="text-xs underline underline-offset-2">
                          View post
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not yet generated</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {canSkipOccurrence(occ.status) && (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={skippingId === occ.id}
                          onClick={() => onSkip(occ)}
                        >
                          {skippingId === occ.id ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : null}
                          {skippingId === occ.id ? "Skipping…" : "Skip"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {total > GMB_SERIES_OCCURRENCES_PAGE_SIZE && (
        <nav aria-label="Occurrence history pagination" className="flex items-center justify-between gap-3" aria-busy={query.isFetching}>
          <Button type="button" size="xs" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} of {pages} · {total} occurrence{total === 1 ? "" : "s"}
          </span>
          <Button type="button" size="xs" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}
