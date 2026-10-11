"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardCheck, Loader2, RefreshCw, RotateCcw, Unplug } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { AuditStatusBadge } from "@/components/gmb/audit-badges";
import { AuditHistory, AuditReportDownload } from "@/components/gmb/audit-history";
import { AuditReport } from "@/components/gmb/audit-report";
import { AuditScheduleCard } from "@/components/gmb/audit-schedule";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { LocationBadges } from "@/components/gmb/location-badges";
import { formatDateTime } from "@/components/gmb/format";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useCreateGmbAudit, useGmbAudit } from "@/hooks/gmb/useGmbAudit";
import { useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import {
  AUDIT_RATE_LIMIT_COOLDOWN_MS,
  auditActionTarget,
  auditFailureMessage,
  auditStartErrorKind,
  auditStartErrorMessage,
  auditSteps,
  failureNeedsReconnect,
  forgetAudit,
  isAuditActive,
  recalledAudit,
  rememberAudit,
} from "@/lib/gmbAudit";
import { isGmbNotFound } from "@/lib/gmbErrors";
import { isProfileExpired, locationTitle } from "@/lib/gmbLocation";
import type { GmbAccount, GmbAudit, GmbLocation } from "@/types/gmb";

/**
 * The Deep audit section (GMB-AUDIT-1): start a read-only audit of the ACTIVE location, follow its progress,
 * read the results. Nothing is typed in — the backend collects everything from Google. The open audit lives in
 * the URL (`?audit=`), so a reload or a shared link reopens it; the backend status is the only progress signal.
 */
export function AuditPanel({
  account,
  activeLocation,
  onReconnect,
}: {
  account: GmbAccount;
  activeLocation: ActiveGmbLocationState;
  onReconnect: () => void;
}) {
  const locations = useGmbLocations(account.id, { enabled: account.connected });

  if (!account.connected) {
    return (
      <GmbEmptyState
        icon={Unplug}
        title="Your Google Business connection needs attention"
        message="Reconnect Google to continue. A deep audit reads your profile fresh from Google."
        action={
          <Button size="sm" onClick={onReconnect}>
            Reconnect Google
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
          icon={ClipboardCheck}
          title="No locations yet"
          message="Discover your locations first — then you can audit any of them here."
        />
      }
    >
      {(location) => (
        <LocationAudit
          key={location.id}
          location={location}
          onReconnect={onReconnect}
          onRefreshLocations={() => void locations.refetch()}
          refreshing={locations.isFetching}
        />
      )}
    </ActiveLocationGate>
  );
}

/* ------------------------------------------------------------------------------- start */

/** Starts an audit and opens it; keeps the 429 cooldown and the start error for the caller to show. */
function useStartAudit(location: GmbLocation) {
  const { go } = useGmbParams();
  const create = useCreateGmbAudit();
  const [coolingDown, setCoolingDown] = useState(false);

  useEffect(() => {
    if (!coolingDown) return;
    const t = setTimeout(() => setCoolingDown(false), AUDIT_RATE_LIMIT_COOLDOWN_MS);
    return () => clearTimeout(t);
  }, [coolingDown]);

  const start = useCallback(() => {
    create.mutate(location.id, {
      onSuccess: (audit) => go({ audit: audit.id }),
      onError: (error) => {
        if (auditStartErrorKind(error) === "rate_limited") setCoolingDown(true);
      },
    });
  }, [create, go, location.id]);

  return { start, pending: create.isPending, error: create.error, coolingDown };
}

function StartError({
  error,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  error: unknown;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const kind = auditStartErrorKind(error);
  return (
    <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4">
      <p className="text-sm text-destructive">{auditStartErrorMessage(error)}</p>
      {kind === "disconnected" && (
        <Button size="sm" variant="outline" className="mt-2" onClick={onReconnect}>
          Reconnect Google
        </Button>
      )}
      {(kind === "expired" || kind === "not_found") && (
        <Button size="sm" variant="outline" className="mt-2" disabled={refreshing} onClick={onRefreshLocations}>
          <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
          {refreshing ? "Refreshing…" : "Refresh locations"}
        </Button>
      )}
    </div>
  );
}

function StartAuditButton({
  label,
  starter,
  disabled,
  variant = "default",
}: {
  label: string;
  starter: ReturnType<typeof useStartAudit>;
  disabled?: boolean;
  variant?: "default" | "outline";
}) {
  return (
    <Button size="sm" variant={variant} disabled={disabled || starter.pending || starter.coolingDown} onClick={starter.start}>
      {starter.pending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <ClipboardCheck className="size-3.5" aria-hidden="true" />
      )}
      {starter.pending ? "Starting…" : label}
    </Button>
  );
}

const CHECKS_SUMMARY = [
  "Profile details, hours and attributes",
  "Categories and services",
  "Reviews and replies",
  "Photos and posts",
  "Local relevance and Google-suggested changes",
];

function AuditStart({
  location,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  location: GmbLocation;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const { go } = useGmbParams();
  const starter = useStartAudit(location);
  const expired = isProfileExpired(location);
  const recalled = recalledAudit(location.id);

  return (
    <div className="space-y-4">
      <section aria-labelledby="gmb-audit-start" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary" aria-hidden="true">
            <ClipboardCheck className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <h3 id="gmb-audit-start" className="text-[15px] font-semibold tracking-tight">
              GMB Deep Audit
            </h3>
            <p className="text-sm text-muted-foreground">
              A read-only health check of this Google Business Profile. Sendlo reads everything fresh from Google —
              you don&apos;t need to enter anything, and nothing on your profile is changed.
            </p>
          </div>
        </div>
        <ul className="mt-4 grid gap-1.5 text-sm sm:grid-cols-2">
          {CHECKS_SUMMARY.map((c) => (
            <li key={c} className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-success" aria-hidden="true" />
              {c}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-muted-foreground">Usually takes under a minute.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <StartAuditButton label="Start Deep Audit" starter={starter} disabled={expired} />
          {recalled && (
            <Button size="sm" variant="outline" onClick={() => go({ audit: recalled })}>
              View latest audit
            </Button>
          )}
        </div>
      </section>

      {expired && (
        <div role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
          <p className="text-sm font-semibold">This profile needs to be reconnected</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This Google Business Profile needs to be reconnected before a new audit can run. Refresh your locations to
            load it from Google again.
          </p>
          <Button variant="outline" size="sm" className="mt-3" disabled={refreshing} onClick={onRefreshLocations}>
            <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {refreshing ? "Refreshing…" : "Refresh locations"}
          </Button>
        </div>
      )}

      {starter.error != null && (
        <StartError error={starter.error} onReconnect={onReconnect} onRefreshLocations={onRefreshLocations} refreshing={refreshing} />
      )}

      <AuditScheduleCard
        location={location}
        onReconnect={onReconnect}
        onRefreshLocations={onRefreshLocations}
        refreshing={refreshing}
      />

      <AuditHistory locationId={location.id} />
    </div>
  );
}

/* ----------------------------------------------------------------------------- progress */

function AuditProgress({ audit, pollFailed }: { audit: GmbAudit; pollFailed: boolean }) {
  const steps = auditSteps(audit.status);
  return (
    <section aria-labelledby="gmb-audit-progress" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="gmb-audit-progress" className="text-[15px] font-semibold tracking-tight">
          Audit in progress
        </h3>
        <AuditStatusBadge status={audit.status} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        You can leave this page — the audit keeps running and you can come back to it.
      </p>
      <ol className="mt-4 space-y-2.5" aria-live="polite">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-2.5 text-sm" aria-current={s.state === "current" ? "step" : undefined}>
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border",
                s.state === "done" && "border-success bg-success text-success-foreground",
                s.state === "current" && "border-primary text-primary",
                s.state === "pending" && "border-border text-muted-foreground",
              )}
              aria-hidden="true"
            >
              {s.state === "done" ? (
                <Check className="size-3" />
              ) : s.state === "current" ? (
                <Loader2 className="size-3 animate-spin" />
              ) : null}
            </span>
            <span className={cn(s.state === "pending" && "text-muted-foreground", s.state === "current" && "font-medium")}>
              {s.label}
              <span className="sr-only">
                {s.state === "done" ? " (done)" : s.state === "current" ? " (in progress)" : " (waiting)"}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {pollFailed && (
        <p role="status" className="mt-3 text-xs text-amber-800 dark:text-warning">
          Couldn&apos;t reach Sendlo to check progress. Retrying…
        </p>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------------------- one audit */

function AuditView({
  auditId,
  location,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  auditId: string;
  location: GmbLocation;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const { go, buildHref } = useGmbParams();
  const query = useGmbAudit(auditId);
  const starter = useStartAudit(location);
  const audit = query.data;
  const belongsHere = audit?.location_id === location.id;

  useEffect(() => {
    if (audit && belongsHere) rememberAudit(location.id, audit.id);
  }, [audit, belongsHere, location.id]);

  const notFound = isGmbNotFound(query.error);
  useEffect(() => {
    if (notFound && recalledAudit(location.id) === auditId) forgetAudit(location.id);
  }, [notFound, auditId, location.id]);

  const hrefFor = useCallback(
    (key: string) => {
      const target = auditActionTarget(key);
      if (!target) return null;
      return target.kind === "route" ? target.href : buildHref({ section: target.section, location: location.id });
    },
    [buildHref, location.id],
  );

  if (query.isPending) return <GmbLoading rows={3} label="Loading audit" />;

  if (!audit) {
    if (notFound) {
      return (
        <GmbEmptyState
          icon={ClipboardCheck}
          title="This audit isn't available"
          message="It may have expired (audit results are kept for 30 days), or it belongs to a different account."
          action={
            <Button size="sm" onClick={() => go({ audit: null })}>
              Back to Deep Audit
            </Button>
          }
        />
      );
    }
    return <GmbErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  if (!belongsHere) {
    return (
      <GmbEmptyState
        icon={ClipboardCheck}
        title="This audit is for a different location"
        message="Switch to that location from the header to see it, or audit this location instead."
        action={
          <Button size="sm" onClick={() => go({ audit: null })}>
            Audit this location
          </Button>
        }
      />
    );
  }

  const active = isAuditActive(audit);
  const failed = audit.status === "FAILED";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Started {formatDateTime(audit.created_at) ?? "—"}
        </p>
        {!active && (
          <div className="flex flex-wrap items-start gap-2">
            {(audit.status === "COMPLETED" || audit.status === "PARTIAL") && audit.result && (
              <AuditReportDownload auditId={audit.id} date={audit.completed_at ?? audit.created_at} />
            )}
            <StartAuditButton label="Run new audit" starter={starter} variant="outline" />
          </div>
        )}
      </div>

      {starter.error != null && (
        <StartError error={starter.error} onReconnect={onReconnect} onRefreshLocations={onRefreshLocations} refreshing={refreshing} />
      )}

      {active ? (
        <AuditProgress audit={audit} pollFailed={query.isError} />
      ) : failed ? (
        <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold">The audit couldn&apos;t be completed</p>
            <AuditStatusBadge status={audit.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{auditFailureMessage(audit.failure_reason)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {failureNeedsReconnect(audit.failure_reason) ? (
              <Button size="sm" onClick={onReconnect}>
                Reconnect Google
              </Button>
            ) : audit.failure_reason === "location_unavailable" ? (
              <Button size="sm" variant="outline" disabled={refreshing} onClick={onRefreshLocations}>
                <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
                {refreshing ? "Refreshing…" : "Refresh locations"}
              </Button>
            ) : (
              <Button size="sm" disabled={starter.pending || starter.coolingDown} onClick={starter.start}>
                <RotateCcw className="size-3.5" aria-hidden="true" /> Try again
              </Button>
            )}
          </div>
        </div>
      ) : (
        <AuditReport audit={audit} hrefFor={hrefFor} />
      )}
    </div>
  );
}

function LocationAudit({
  location,
  onReconnect,
  onRefreshLocations,
  refreshing,
}: {
  location: GmbLocation;
  onReconnect: () => void;
  onRefreshLocations: () => void;
  refreshing: boolean;
}) {
  const { audit: auditId } = useGmbParams();
  return (
    <div className="space-y-4">
      <div className="min-w-0 space-y-1.5">
        <h2 className="break-words text-[15px] font-semibold tracking-tight">{locationTitle(location)}</h2>
        <LocationBadges location={location} />
      </div>
      {auditId ? (
        <AuditView
          key={auditId}
          auditId={auditId}
          location={location}
          onReconnect={onReconnect}
          onRefreshLocations={onRefreshLocations}
          refreshing={refreshing}
        />
      ) : (
        <AuditStart location={location} onReconnect={onReconnect} onRefreshLocations={onRefreshLocations} refreshing={refreshing} />
      )}
    </div>
  );
}
