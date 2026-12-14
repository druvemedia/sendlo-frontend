"use client";

import { useState } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, ExternalLink, ListChecks, Loader2, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ActiveLocationGate } from "@/components/gmb/active-location-gate";
import { AuditSeverityBadge } from "@/components/gmb/audit-badges";
import { formatDateTime } from "@/components/gmb/format";
import { FixPanel } from "@/components/gmb/fix-panel";
import { GmbEmptyState, GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import type { ActiveGmbLocationState } from "@/components/gmb/use-active-gmb-location";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { ACTIONS_PAGE_SIZE, useGmbActionSummary, useGmbActions, useUpdateActionStatus } from "@/hooks/gmb/useGmbActions";
import {
  ACTION_STATUS_LABELS,
  ACTION_VIEWS,
  DISMISS_REASON_LABELS,
  GOOGLE_BUSINESS_PROFILE_URL,
  actionErrorMessage,
  fixWorkflowTarget,
  verificationText,
} from "@/lib/gmbActions";
import { auditDomainLabel } from "@/lib/gmbAudit";
import type {
  GmbAccount,
  GmbActionDismissReason,
  GmbActionFix,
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
 *
 * GMB-AUTOFIX-P1: each item says where it can be fixed today (`action.fix`): a button into the existing Sendlo
 * workflow (replies, posts, series, business details, services, reconnect), and/or step-by-step instructions for
 * Google Business Profile with a link to Google's own site. Older backends send no `fix`; the card then shows the
 * previous "Sendlo can help" line.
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
      {(location) => <LocationActions key={location.id} location={location} onReconnect={onReconnect} />}
    </ActiveLocationGate>
  );
}

function LocationActions({ location, onReconnect }: { location: GmbLocation; onReconnect: () => void }) {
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
              <ActionCard key={a.id} action={a} locationId={location.id} onReconnect={onReconnect} />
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

function ActionCard({
  action,
  locationId,
  onReconnect,
}: {
  action: GmbAuditAction;
  locationId: string;
  onReconnect: () => void;
}) {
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
      {action.fix ? (
        !fixed &&
        action.status !== "DISMISSED" &&
        (action.fix.mode === "AI_PROPOSAL" ? (
          <>
            {/* The panel drafts DESCRIPTION text only. A proposal kind this build doesn't handle (e.g. a future
                services proposal) must never be treated as description text: it gets the Google steps alone. */}
            {isDescriptionProposal(action.fix) && (
              <FixPanel action={action} locationId={locationId} onReconnect={onReconnect} />
            )}
            {action.fix.manual && (
              <FixGuide
                fix={{ ...action.fix, mode: "MANUAL_OUTSIDE", workflow: null }}
                locationId={locationId}
                onReconnect={onReconnect}
                idPrefix={titleId}
              />
            )}
          </>
        ) : (
          <FixGuide fix={action.fix} locationId={locationId} onReconnect={onReconnect} idPrefix={titleId} />
        ))
      ) : (
        sendlo && <p className="mt-1 text-xs text-muted-foreground">Sendlo can help: {sendlo}</p>
      )}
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

/** Where to fix an action today. Never changes anything itself: it opens an existing Sendlo screen, starts the
 * existing reconnect flow, or shows instructions for Google Business Profile (linking only Google's fixed URL). */
/** `proposal` is always sent with AI_PROPOSAL; an older payload without it was description-only (GMB-AUTOFIX-P2). */
function isDescriptionProposal(fix: GmbActionFix): boolean {
  return (fix.proposal?.kind ?? "DESCRIPTION") === "DESCRIPTION";
}

function FixGuide({
  fix,
  locationId,
  onReconnect,
  idPrefix,
}: {
  fix: GmbActionFix;
  locationId: string;
  onReconnect: () => void;
  idPrefix: string;
}) {
  const { go } = useGmbParams();
  const [open, setOpen] = useState(false);
  if (fix.mode !== "GUIDED_EXISTING" && fix.mode !== "MANUAL_OUTSIDE") return null;
  const target = fixWorkflowTarget(fix);
  const steps = fix.manual?.steps ?? [];
  const inSendlo = fix.mode === "GUIDED_EXISTING" && target !== null;
  const stepsId = `${idPrefix}-google-steps`;
  return (
    <div className="mt-3 rounded-xl border border-border/70 bg-muted/30 p-3">
      <p className="text-xs font-medium">{inSendlo ? "Fix this in Sendlo" : "Fix this on Google"}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {target?.kind === "section" && (
          <Button
            size="sm"
            variant={inSendlo ? "default" : "outline"}
            onClick={() => go({ section: target.section, location: locationId })}
          >
            {target.label}
          </Button>
        )}
        {target?.kind === "reconnect" && (
          <Button size="sm" variant={inSendlo ? "default" : "outline"} onClick={onReconnect}>
            {target.label}
          </Button>
        )}
        {steps.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={open}
            aria-controls={stepsId}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Hide steps" : inSendlo ? "Or do it on Google" : "How to fix this on Google"}
          </Button>
        )}
      </div>
      {fix.workflow && !fix.workflow.available && (
        <p className="mt-2 text-xs text-muted-foreground">
          {fix.workflow.label} isn&apos;t available right now, so make this change on Google instead.
        </p>
      )}
      {open && steps.length > 0 && (
        <div id={stepsId} className="mt-2">
          <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            {steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <a
            href={GOOGLE_BUSINESS_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-2"
          >
            Open Google Business Profile <ExternalLink className="size-3" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      )}
    </div>
  );
}
