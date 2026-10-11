"use client";

import { useState } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, ListChecks, Loader2, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { AuditSeverityBadge } from "@/components/gmb/audit-badges";
import { formatDateTime } from "@/components/gmb/format";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { ACTIONS_PAGE_SIZE, useGmbActionSummary, useGmbActions, useUpdateActionStatus } from "@/hooks/gmb/useGmbActions";
import {
  ACTION_STATUS_LABELS,
  ACTION_VIEWS,
  DISMISS_REASON_LABELS,
  actionErrorMessage,
  verificationText,
} from "@/lib/gmbActions";
import { auditDomainLabel } from "@/lib/gmbAudit";
import type {
  GmbAccount,
  GmbActionDismissReason,
  GmbActionStatus,
  GmbActionView,
  GmbAuditAction,
  GmbLocation,
} from "@/types/gmb";

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/**
 * GMB-AUDIT-5 Action Center: the active location's issues from its audits, as a to-do list. The owner moves an
 * item through To do / In progress / Marked done / Dismissed; whether it is actually FIXED is only ever decided
 * by a later audit ("Verified fixed"). Nothing here changes the Google profile.
 */
export function ActionCenterPanel({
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
        title="Your Google Business connection needs attention"
        message="Reconnect Google to continue."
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
      empty={<GmbEmptyState icon={ListChecks} title="No locations yet" message="Discover your locations first." />}
    >
      {(location) => <LocationActions key={location.id} location={location} />}
    </ActiveLocationGate>
  );
}

function LocationActions({ location }: { location: GmbLocation }) {
  const { go } = useGmbParams();
  const [view, setView] = useState<GmbActionView>("open");
  const [page, setPage] = useState(1);
  const actions = useGmbActions(location.id, view, page);
  const summary = useGmbActionSummary(location.id);
  const items = actions.data?.items ?? [];
  const total = actions.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / ACTIONS_PAGE_SIZE));
  const counts = summary.data;
  const nothingYet = counts && counts.open + counts.completed + counts.dismissed + counts.fixed === 0;

  return (
    <section aria-labelledby="gmb-action-center" className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <h3 id="gmb-action-center" className="text-[15px] font-semibold tracking-tight">
          Action Center
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Issues your deep audits found for this location, most important first. Marking one done doesn&apos;t change
          anything on Google — the next audit checks whether it&apos;s actually fixed.
        </p>
        <div role="group" aria-label="Show actions" className="mt-3 flex flex-wrap gap-2">
          {ACTION_VIEWS.map((v) => (
            <Button
              key={v.value}
              size="sm"
              variant={view === v.value ? "default" : "outline"}
              aria-pressed={view === v.value}
              onClick={() => {
                setView(v.value);
                setPage(1);
              }}
            >
              {v.label}
              {counts && <span className="tabular-nums opacity-80">({counts[v.value as keyof typeof counts]})</span>}
            </Button>
          ))}
        </div>
      </div>

      <div aria-live="polite" aria-busy={actions.isFetching}>
        {actions.isPending ? (
          <GmbLoading rows={3} label="Loading actions" />
        ) : actions.isError ? (
          <GmbErrorState error={actions.error} onRetry={() => void actions.refetch()} />
        ) : items.length === 0 ? (
          <GmbEmptyState
            icon={view === "fixed" ? BadgeCheck : ListChecks}
            title={nothingYet ? "No actions yet" : EMPTY_TITLES[view]}
            message={
              nothingYet
                ? "Run a deep audit for this location — anything that needs attention will appear here."
                : EMPTY_MESSAGES[view]
            }
            action={
              nothingYet ? (
                <Button size="sm" variant="outline" onClick={() => go({ section: "audit", location: location.id })}>
                  Go to Deep audit
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="space-y-3">
            {items.map((a) => (
              <ActionCard key={a.id} action={a} locationId={location.id} />
            ))}
          </ul>
        )}
      </div>

      {total > ACTIONS_PAGE_SIZE && (
        <nav aria-label="Action pages" className="flex items-center justify-between gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1 || actions.isFetching} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages || actions.isFetching} onClick={() => setPage((p) => p + 1)}>
            Next <ChevronRight className="size-3.5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </section>
  );
}

const EMPTY_TITLES: Record<GmbActionView, string> = {
  open: "Nothing to do right now",
  completed: "Nothing marked done",
  dismissed: "Nothing dismissed",
  fixed: "Nothing verified yet",
  all: "No actions",
};
const EMPTY_MESSAGES: Record<GmbActionView, string> = {
  open: "Every issue from your latest audits is done, dismissed or fixed.",
  completed: "Items you mark done appear here until an audit verifies them.",
  dismissed: "Items you dismiss appear here. You can restore them at any time.",
  fixed: "When a later audit confirms an issue is fixed, it appears here.",
  all: "",
};

const NEXT_STEPS: Record<GmbActionStatus, Array<{ to: GmbActionStatus; label: string }>> = {
  OPEN: [
    { to: "IN_PROGRESS", label: "Start" },
    { to: "COMPLETED", label: "Mark done" },
  ],
  IN_PROGRESS: [
    { to: "COMPLETED", label: "Mark done" },
    { to: "OPEN", label: "Back to to-do" },
  ],
  COMPLETED: [{ to: "OPEN", label: "Reopen" }],
  DISMISSED: [{ to: "OPEN", label: "Restore" }],
};

const DONE_FEEDBACK: Partial<Record<GmbActionStatus, string>> = {
  IN_PROGRESS: "Marked in progress.",
  COMPLETED: "Marked done. The next audit will check whether it's fixed.",
  DISMISSED: "Dismissed.",
  OPEN: "Moved back to your to-do list.",
};

function ActionCard({ action, locationId }: { action: GmbAuditAction; locationId: string }) {
  const { go } = useGmbParams();
  const update = useUpdateActionStatus();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dismissOpen, setDismissOpen] = useState(false);
  const [reason, setReason] = useState<GmbActionDismissReason | "">("");
  const fixed = action.verification === "VERIFIED_FIXED";
  const verification = verificationText(action.verification, action.status);
  const lastSeen = formatDateTime(action.last_detected_at);
  const sendlo = action.sendlo_action?.type === "SENDLO_AVAILABLE" ? action.sendlo_action.label : null;
  const titleId = `gmb-action-${action.id}`;

  const move = (to: GmbActionStatus, dismissReason?: GmbActionDismissReason) => {
    setFeedback(null);
    update.mutate(
      { action, input: { status: to, ...(dismissReason ? { dismiss_reason: dismissReason } : {}) } },
      { onSuccess: () => setFeedback(DONE_FEEDBACK[to] ?? "Saved."), onSettled: () => setDismissOpen(false) },
    );
  };

  return (
    <li aria-labelledby={titleId} className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <AuditSeverityBadge severity={action.severity} />
        <Badge variant="outline">{auditDomainLabel(action.impact_area)}</Badge>
        {fixed ? (
          <Badge variant="secondary" className="bg-success/15 text-emerald-800 dark:text-success">
            <BadgeCheck className="size-3" aria-hidden="true" /> Verified fixed
          </Badge>
        ) : (
          <Badge variant="secondary">{ACTION_STATUS_LABELS[action.status]}</Badge>
        )}
      </div>
      <p id={titleId} className="mt-2 text-sm font-semibold">
        {action.title}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{action.recommendation}</p>
      {sendlo && <p className="mt-1 text-xs text-muted-foreground">Sendlo can help: {sendlo}</p>}
      {verification && (
        <p className={fixed ? "mt-2 text-xs text-emerald-800 dark:text-success" : "mt-2 text-xs text-muted-foreground"}>
          {verification}
          {fixed && action.verified_at ? ` (${formatDateTime(action.verified_at)})` : ""}
        </p>
      )}
      {action.status === "DISMISSED" && action.dismiss_reason && (
        <p className="mt-1 text-xs text-muted-foreground">Reason: {DISMISS_REASON_LABELS[action.dismiss_reason]}</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Found in {action.times_detected} audit{action.times_detected === 1 ? "" : "s"}
        {lastSeen ? ` · last seen ${lastSeen}` : ""}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {action.source.audit_available && action.source.audit_id ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => go({ section: "audit", location: locationId, audit: action.source.audit_id })}
            aria-label={`Open the audit that found: ${action.title}`}
          >
            View source audit
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Source audit no longer available (audits are kept 30 days)</span>
        )}
        {!fixed &&
          NEXT_STEPS[action.status].map((step) => (
            <Button key={step.to} size="sm" variant="outline" disabled={update.isPending} onClick={() => move(step.to)}>
              {update.isPending && update.variables?.input.status === step.to && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {step.label}
            </Button>
          ))}
        {!fixed && (action.status === "OPEN" || action.status === "IN_PROGRESS") && (
          <Button size="sm" variant="ghost" disabled={update.isPending} onClick={() => setDismissOpen(true)}>
            Dismiss
          </Button>
        )}
      </div>

      {feedback && (
        <p role="status" className="mt-2 text-xs text-emerald-800 dark:text-success">
          {feedback}
        </p>
      )}
      {update.isError && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {actionErrorMessage(update.error)}
        </p>
      )}

      <ConfirmDialog
        open={dismissOpen}
        onOpenChange={(open) => {
          if (!open && !update.isPending) setDismissOpen(false);
        }}
        title="Dismiss this action?"
        description="It moves to Dismissed and stays there even if later audits find it again. You can restore it at any time."
        confirmLabel={update.isPending ? "Dismissing…" : "Dismiss"}
        loading={update.isPending}
        onConfirm={() => move("DISMISSED", reason || undefined)}
      >
        <label className="block space-y-1 text-sm">
          <span>Reason (optional)</span>
          <select className={SELECT_CLASS} value={reason} onChange={(e) => setReason(e.target.value as GmbActionDismissReason | "")}>
            <option value="">No reason</option>
            {(Object.keys(DISMISS_REASON_LABELS) as GmbActionDismissReason[]).map((r) => (
              <option key={r} value={r}>
                {DISMISS_REASON_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
      </ConfirmDialog>
    </li>
  );
}
