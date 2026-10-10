"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ShieldCheck, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { formatDateTime } from "@/components/gmb/format";
import {
  refreshPostAutomationAffected,
  usePostAutomation,
  useGrantPostConsent,
  useRevokePostConsent,
  useSetPostMode,
} from "@/hooks/gmb/useGmbPostAutomation";
import { gmb } from "@/api/gmb";
import { qk } from "@/lib/queryKeys";
import {
  GMB_POST_CONSENT_TEXT,
  isPostAutomationOn,
  isPostConsentActive,
  postAutomationErrorMessage,
} from "@/lib/gmbPostAutomation";
import type { GmbPostAutomation } from "@/types/gmb";

export const POST_REVOKE_EXPLANATION =
  "Revoking stops automatic approval for this location. Automatically approved posts that are scheduled but not " +
  "yet published are cancelled and return to your review. Posts that are already published are not affected.";
export const POST_TURN_OFF_EXPLANATION =
  "Turning this off stops automatic approval. Automatically approved posts that are scheduled but not yet " +
  "published are cancelled and return to your review. Posts that are already published are not affected. Your " +
  "consent stays on record.";

type Feedback = "granted" | "revoked" | "on" | "off" | null;
const FEEDBACK_TEXT: Record<Exclude<Feedback, null>, string> = {
  granted: "Consent recorded. The status above shows whether automatic approval is now in effect.",
  revoked: "Consent revoked. Pending automatically approved posts were returned for your review.",
  on: "Saved. The status above shows whether automatic approval is now in effect.",
  off: "Automatic approval turned off. Pending automatically approved posts were returned for your review.",
};

/**
 * GMB-12H-2: "Automatic approval of recurring posts" — entirely separate from the review-reply
 * automation cards. Presents the backend's own state and submits the owner's explicit actions; it never
 * decides eligibility itself. "ON" is shown only when `effective_post_mode === "AUTO_SERIES"`, whatever
 * the requested mode or consent row say. There is no optimistic state: every control reflects the last
 * server response, and any failure re-reads it.
 */
export function PostAutomationStatus({ locationId }: { locationId: string }) {
  const query = usePostAutomation(locationId);
  useFollowReplyKillSwitch(locationId);
  if (query.isPending) return <GmbLoading rows={2} label="Loading automatic approval status" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <PostAutomationInner locationId={locationId} state={query.data} />;
}

/**
 * The review-reply settings' kill switch (`AUTOMATION_DISABLED`) also turns post auto-approval off and
 * returns pending auto-approved posts server-side. Rather than changing the reply save itself, this card
 * passively watches that cached setting (`enabled: false` — it never sends a request of its own) and, when
 * it changes, re-reads its own state — plus the affected posts/series when automation was switched off.
 */
function useFollowReplyKillSwitch(locationId: string) {
  const qc = useQueryClient();
  const reply = useQuery({
    queryKey: qk.gmbAutomation(locationId),
    queryFn: () => gmb.getAutomationSettings(locationId),
    enabled: false,
    retry: false,
  });
  const status = reply.data?.status;
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current !== undefined && status !== undefined && status !== previous.current) {
      void qc.invalidateQueries({ queryKey: qk.gmbPostAutomation(locationId) });
      if (status === "AUTOMATION_DISABLED") refreshPostAutomationAffected(qc, locationId);
    }
    previous.current = status;
  }, [status, locationId, qc]);
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline font-medium text-foreground">{label}: </dt>
      <dd className="inline break-words">{children}</dd>
    </div>
  );
}

function PostAutomationInner({ locationId, state }: { locationId: string; state: GmbPostAutomation }) {
  const grant = useGrantPostConsent(locationId);
  const revoke = useRevokePostConsent(locationId);
  const setMode = useSetPostMode(locationId);
  const [dialog, setDialog] = useState<"grant" | "revoke" | "on" | "off" | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const on = isPostAutomationOn(state);
  const consentActive = isPostConsentActive(state);
  const consent = state.post_automation_consent;
  const outdated = !!consent && consent.revoked_at === null && !consentActive;
  const automationOff = state.automation_status !== "AUTOMATION_ENABLED";
  // Offer a way IN only when the backend says it is available; a way OUT (turn off / revoke) is always offered.
  const canEnable = state.feature_enabled && !automationOff;
  const busy = grant.isPending || revoke.isPending || setMode.isPending;
  const error = grant.error ?? revoke.error ?? setMode.error;

  function closeDialog(open: boolean) {
    if (!open && !busy) {
      setDialog(null);
      setAcknowledged(false);
    }
  }
  function reset() {
    grant.reset();
    revoke.reset();
    setMode.reset();
    setFeedback(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {on ? (
          <Badge variant="outline" className="gap-1.5 border-success/40 bg-success/10 text-emerald-800 dark:text-success">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Automatic approval is ON
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1.5 text-muted-foreground">
            <ShieldOff className="size-3.5" aria-hidden="true" />
            Automatic approval is off — every post waits for your approval
          </Badge>
        )}
      </div>

      <ul className="space-y-1.5 rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
        <li className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>Applies only to recurring post series you switch to automatic approval — never to posts you create yourself.</span>
        </li>
        <li className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>An approved post still publishes at its scheduled time. Anything that doesn&apos;t pass the automatic checks waits for your review.</span>
        </li>
      </ul>

      {!state.feature_enabled && (
        <p role="note" className="rounded-lg border border-border bg-background p-3 text-xs">
          Automatic approval of recurring posts isn&apos;t available yet.
        </p>
      )}
      {state.feature_enabled && automationOff && (
        <p role="note" className="rounded-lg border border-border bg-background p-3 text-xs">
          Automation is turned off for this location in the review reply settings above, so automatic approval can&apos;t be
          turned on.
        </p>
      )}
      {outdated && (
        <p role="note" className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-xs">
          The consent text has changed since you agreed to it, so automatic approval is paused. Revoke the old consent,
          then agree to the current text to use it again.
        </p>
      )}

      {error != null && <ErrorBanner message={postAutomationErrorMessage(error)} />}
      {feedback && (
        <p role="status" className="text-xs text-muted-foreground">
          {FEEDBACK_TEXT[feedback]}
        </p>
      )}

      <section aria-labelledby="gmb-post-consent-heading" className="rounded-xl border border-border p-3">
        <h4 id="gmb-post-consent-heading" className="text-xs font-semibold">
          Consent for automatic approval
        </h4>
        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
          <Detail label="Requested setting">
            {state.post_mode === "AUTO_SERIES" ? "Automatic approval for series set to automatic" : "Approval required"}
          </Detail>
          {consent ? (
            <>
              <Detail label="Granted">{formatDateTime(consent.granted_at) ?? "Unknown"}</Detail>
              <Detail label="Consent version acknowledged">{consent.consent_text_version}</Detail>
              {consent.revoked_at && <Detail label="Revoked">{formatDateTime(consent.revoked_at) ?? "Unknown"}</Detail>}
            </>
          ) : (
            <Detail label="Consent">No consent has been given for this location.</Detail>
          )}
        </dl>

        <div className="mt-3 flex flex-wrap gap-2">
          {!consent || consent.revoked_at ? (
            canEnable && (
              <Button size="sm" disabled={busy} onClick={() => { reset(); setDialog("grant"); }}>
                Review and agree…
              </Button>
            )
          ) : (
            <>
              {consentActive && state.post_mode !== "AUTO_SERIES" && canEnable && (
                <Button size="sm" disabled={busy} onClick={() => { reset(); setDialog("on"); }}>
                  Turn on automatic approval
                </Button>
              )}
              {state.post_mode === "AUTO_SERIES" && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => { reset(); setDialog("off"); }}>
                  {setMode.isPending ? "Turning off…" : "Turn off automatic approval"}
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => { reset(); setDialog("revoke"); }}>
                {revoke.isPending ? "Revoking…" : "Revoke consent"}
              </Button>
            </>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={dialog === "grant"}
        onOpenChange={closeDialog}
        title="Allow automatic approval of recurring posts?"
        description="Read the consent below. Nothing changes until you confirm."
        confirmLabel="I agree — allow automatic approval"
        loading={grant.isPending}
        confirmDisabled={!acknowledged}
        onConfirm={() => {
          // The live backend version from the latest response — never a frontend literal.
          grant.mutate(state.current_post_consent_text_version, {
            onSuccess: () => setFeedback("granted"),
            onSettled: () => { setDialog(null); setAcknowledged(false); },
          });
        }}
      >
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border p-3 text-xs">
          <p>{GMB_POST_CONSENT_TEXT}</p>
          <p className="text-[11px] text-muted-foreground">Consent version: {state.current_post_consent_text_version}</p>
        </div>
        <label className="flex items-start gap-2 text-xs">
          <Checkbox checked={acknowledged} onCheckedChange={(v) => setAcknowledged(v === true)} aria-label="I have read and agree to this consent" />
          <span>I have read and agree to this consent.</span>
        </label>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "on"}
        onOpenChange={closeDialog}
        title="Turn on automatic approval?"
        description="Posts in series you set to automatic approval will be approved without your review when they pass the automatic checks, and published at their scheduled times."
        confirmLabel="Turn on"
        loading={setMode.isPending}
        onConfirm={() => {
          setMode.mutate("AUTO_SERIES", { onSuccess: () => setFeedback("on"), onSettled: () => setDialog(null) });
        }}
      />

      <ConfirmDialog
        open={dialog === "off"}
        onOpenChange={closeDialog}
        title="Turn off automatic approval?"
        description={POST_TURN_OFF_EXPLANATION}
        destructive
        confirmLabel="Turn off"
        loading={setMode.isPending}
        onConfirm={() => {
          setMode.mutate("APPROVAL_REQUIRED", { onSuccess: () => setFeedback("off"), onSettled: () => setDialog(null) });
        }}
      />

      <ConfirmDialog
        open={dialog === "revoke"}
        onOpenChange={closeDialog}
        title="Revoke consent for automatic approval?"
        description={POST_REVOKE_EXPLANATION}
        destructive
        confirmLabel="Revoke consent"
        loading={revoke.isPending}
        onConfirm={() => {
          revoke.mutate(undefined, { onSuccess: () => setFeedback("revoked"), onSettled: () => setDialog(null) });
        }}
      />
    </div>
  );
}
