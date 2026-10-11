"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuditStatusBadge } from "@/components/gmb/audit-badges";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { AUDIT_HISTORY_PAGE_SIZE, useDownloadAuditReport, useGmbAuditHistory } from "@/hooks/gmb/useGmbAudit";
import { auditBandLabel, auditReportErrorMessage } from "@/lib/gmbAudit";
import type { GmbAuditHistoryItem, GmbAuditStatus } from "@/types/gmb";

const STATUS_FILTERS: Array<{ value: "" | GmbAuditStatus; label: string }> = [
  { value: "", label: "All audits" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PARTIAL", label: "Completed with limited data" },
  { value: "FAILED", label: "Couldn't complete" },
];

const SELECT_CLASS =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/**
 * GMB-AUDIT-4: this location's past audits (newest first), each with its STORED score and a PDF of the stored
 * report. Nothing is recalculated here; a missing score/name is labelled as such, never shown as 0.
 */
export function AuditHistory({ locationId }: { locationId: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | GmbAuditStatus>("");
  const history = useGmbAuditHistory(locationId, page, status || undefined);
  const items = history.data?.items ?? [];
  const total = history.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / AUDIT_HISTORY_PAGE_SIZE));

  return (
    <section aria-labelledby="gmb-audit-history" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 id="gmb-audit-history" className="text-[15px] font-semibold tracking-tight">
            Audit history
          </h3>
          <p className="text-xs text-muted-foreground">
            Results are kept for 30 days. Reports use the results stored at the time. Times here are in your device&apos;s
            time zone; PDF reports show UTC.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <span className="sr-only">Filter audits by status</span>
          <select
            className={SELECT_CLASS}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "" | GmbAuditStatus);
              setPage(1);
            }}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3" aria-live="polite" aria-busy={history.isFetching}>
        {history.isPending ? (
          <GmbLoading rows={2} label="Loading audit history" />
        ) : history.isError ? (
          <GmbErrorState error={history.error} onRetry={() => void history.refetch()} />
        ) : items.length === 0 ? (
          <GmbEmptyState
            icon={History}
            title={status ? "No audits match this filter" : "No audits yet"}
            message={status ? "Try another filter." : "Start a deep audit and it will appear here."}
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <HistoryRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </div>

      {total > AUDIT_HISTORY_PAGE_SIZE && (
        <nav aria-label="Audit history pages" className="mt-3 flex items-center justify-between gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1 || history.isFetching} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="size-3.5" aria-hidden="true" /> Newer
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages || history.isFetching} onClick={() => setPage((p) => p + 1)}>
            Older <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </section>
  );
}

function scoreText(item: GmbAuditHistoryItem): string {
  if (item.status === "FAILED") return "No result";
  if (!item.is_terminal) return "In progress";
  if (item.overall_score === null) return "Insufficient data";
  return `${item.overall_score}/100${item.overall_band ? ` · ${auditBandLabel(item.overall_band)}` : ""}`;
}

function HistoryRow({ item }: { item: GmbAuditHistoryItem }) {
  const { go } = useGmbParams();
  const download = useDownloadAuditReport();
  const when = formatDateTime(item.completed_at ?? item.created_at) ?? "—";
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium tabular-nums">{when}</span>
          <AuditStatusBadge status={item.status} />
          {item.triggered_by === "SCHEDULE" && (
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground">Scheduled</span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {scoreText(item)}
          {(item.risk_gate === "CRITICAL" || item.risk_gate === "HIGH") && " · score capped by a risk"}
          {!item.location_name_available && " · name no longer available"}
        </p>
        {download.isError && (
          <p role="alert" className="text-xs text-destructive">
            {auditReportErrorMessage(download.error)}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => go({ audit: item.id })}>
          Open
        </Button>
        {item.report_available && (
          <Button
            size="sm"
            variant="outline"
            disabled={download.isPending}
            onClick={() => download.mutate({ auditId: item.id, date: item.completed_at ?? item.created_at })}
            aria-label={`Download PDF report for the audit of ${when}`}
          >
            {download.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Download className="size-3.5" aria-hidden="true" />}
            {download.isPending ? "Preparing…" : "PDF"}
          </Button>
        )}
      </div>
    </li>
  );
}

/** "Download PDF" for an open, finished audit (same hook and error copy as the history rows). */
export function AuditReportDownload({ auditId, date }: { auditId: string; date: string | null }) {
  const download = useDownloadAuditReport();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate({ auditId, date })}>
        {download.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Download className="size-3.5" aria-hidden="true" />}
        {download.isPending ? "Preparing PDF…" : "Download PDF"}
      </Button>
      {download.isError && (
        <p role="alert" className="max-w-xs text-right text-xs text-destructive">
          {auditReportErrorMessage(download.error)}
        </p>
      )}
    </div>
  );
}
