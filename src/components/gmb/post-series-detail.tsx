"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Pause, Pencil, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ErrorBanner } from "@/components/shared/error-banner";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { PostSeriesFormDialog } from "@/components/gmb/post-series-form";
import { PostSeriesOccurrences } from "@/components/gmb/post-series-occurrences";
import { SeriesPausedReasonBadge, SeriesStatusBadge } from "@/components/gmb/post-series-status-badge";
import { formatDateTime } from "@/components/gmb/format";
import { useCancelPostSeries, usePausePostSeries, usePostSeries, useResumePostSeries } from "@/hooks/gmb/useGmbPostSeries";
import { isGmbNotFound, gmbErrorMessage } from "@/lib/gmbErrors";
import { approvalModeLabel, canCancelSeries, canEditSeries, canPauseSeries, canResumeSeries, endConditionSummary, recurrenceSummary } from "@/lib/gmbPostSeries";
import { timezoneLabel } from "@/lib/gmbTimezone";
import type { GmbPostSeries } from "@/types/gmb";

export const SERIES_UNAVAILABLE_MESSAGE = "This recurring series is no longer available.";

/**
 * One opened series — the full current configuration (backend-authoritative throughout; nothing here
 * predicts a future occurrence or recomputes a pattern), its lifecycle actions, and its occurrence
 * history. A 404 (gone, or not the owner's) is reported via `onUnavailable`, exactly like
 * `PostDetail`'s own handling of a missing post.
 */
export function PostSeriesDetail({
  seriesId,
  locationId,
  backHref,
  hrefForPost,
  onUnavailable,
}: {
  seriesId: string;
  locationId: string;
  backHref: string;
  hrefForPost: (postId: string) => string;
  onUnavailable: () => void;
}) {
  const query = usePostSeries(seriesId);

  const back = (
    <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-3.5" aria-hidden="true" /> All series
    </Link>
  );

  if (query.isPending) return <GmbLoading rows={4} label="Loading series" />;

  if (isGmbNotFound(query.error)) {
    onUnavailable();
    return (
      <div className="space-y-3">
        {back}
        <p role="status" className="text-sm text-muted-foreground">
          {SERIES_UNAVAILABLE_MESSAGE}
        </p>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-3">
        {back}
        <GmbErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {back}
      <PostSeriesView series={query.data} locationId={locationId} hrefForPost={hrefForPost} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-[160px_1fr] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

function PostSeriesView({ series, locationId, hrefForPost }: { series: GmbPostSeries; locationId: string; hrefForPost: (postId: string) => string }) {
  const pause = usePausePostSeries(series.id);
  const resume = useResumePostSeries(series.id);
  const cancel = useCancelPostSeries(series.id);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const busy = pause.isPending || resume.isPending || cancel.isPending;

  return (
    <section aria-labelledby={`gmb-series-${series.id}`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4">
        <div className="min-w-0 space-y-1.5">
          <h2 id={`gmb-series-${series.id}`} className="text-[15px] font-semibold tracking-tight">
            {recurrenceSummary(series)}
          </h2>
          <span className="flex flex-wrap items-center gap-1.5">
            <SeriesStatusBadge status={series.status} />
            <SeriesPausedReasonBadge reason={series.paused_reason} />
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEditSeries(series) && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditOpen(true)}>
              <Pencil className="size-3.5" aria-hidden="true" /> Edit
            </Button>
          )}
          {canPauseSeries(series) && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => pause.mutate()}>
              {pause.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
              {pause.isPending ? "Pausing…" : "Pause"}
            </Button>
          )}
          {canResumeSeries(series) && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => resume.mutate()}>
              {resume.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
              {resume.isPending ? "Resuming…" : "Resume"}
            </Button>
          )}
          {canCancelSeries(series) && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmCancelOpen(true)}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Cancel series
            </Button>
          )}
        </div>
      </div>

      {pause.isError && <ErrorBanner message={gmbErrorMessage(pause.error)} />}
      {resume.isError && <ErrorBanner message={gmbErrorMessage(resume.error)} />}
      {cancel.isError && <ErrorBanner message={gmbErrorMessage(cancel.error)} />}

      <section aria-labelledby="gmb-series-config" className="rounded-2xl border border-border bg-card px-4 py-2">
        <h3 id="gmb-series-config" className="pt-2 text-[13px] font-semibold">
          Configuration
        </h3>
        <dl className="mt-1 divide-y divide-border">
          <Row label="Recurrence">{recurrenceSummary(series)}</Row>
          {series.frequency_unit === "WEEK" && <Row label="Days">{series.weekdays.join(", ") || "None selected"}</Row>}
          <Row label="Timezone">{timezoneLabel(series.time_zone)}</Row>
          <Row label="Start date">{series.start_date}</Row>
          <Row label="Ends">{endConditionSummary(series)}</Row>
          <Row label="Approval">{approvalModeLabel(series.approval_mode)}</Row>
          <Row label="Topic">{series.template.topic_mode === "MANUAL" ? (series.template.topic ?? "—") : "Automatic"}</Row>
          {series.template.details && <Row label="Details">{series.template.details}</Row>}
          {series.template.cta_action_type && (
            <Row label="Button">
              {series.template.cta_action_type}
              {series.template.cta_url ? <span className="text-muted-foreground"> · {series.template.cta_url}</span> : null}
            </Row>
          )}
          <Row label="Version">{series.version}</Row>
          <Row label="Consecutive failures">{series.consecutive_failures}</Row>
          <Row label="Created">{formatDateTime(series.created_at) ?? series.created_at}</Row>
          {series.paused_at && <Row label="Paused">{formatDateTime(series.paused_at) ?? series.paused_at}</Row>}
          {series.cancelled_at && <Row label="Cancelled">{formatDateTime(series.cancelled_at) ?? series.cancelled_at}</Row>}
          {series.completed_at && <Row label="Completed">{formatDateTime(series.completed_at) ?? series.completed_at}</Row>}
        </dl>
      </section>

      <section aria-labelledby="gmb-series-occurrences" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-series-occurrences" className="mb-3 text-[13px] font-semibold">
          Occurrence history
        </h3>
        <PostSeriesOccurrences seriesId={series.id} hrefForPost={hrefForPost} />
      </section>

      <PostSeriesFormDialog
        locationId={locationId}
        mode="edit"
        series={series}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSaved={() => setEditOpen(false)}
      />

      <ConfirmDialog
        open={confirmCancelOpen}
        onOpenChange={(open) => {
          if (!open && !cancel.isPending) setConfirmCancelOpen(false);
        }}
        title="Cancel this recurring series?"
        description="No more posts will be drafted from this series. Posts already published stay on Google. This can't be undone."
        destructive
        confirmLabel={cancel.isPending ? "Cancelling…" : "Cancel series"}
        loading={cancel.isPending}
        onConfirm={() => {
          cancel.mutate(undefined, { onSettled: () => setConfirmCancelOpen(false) });
        }}
      />
    </section>
  );
}
