"use client";

import { useState } from "react";
import { ShieldCheck, ShieldOff, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbAutomation, useGrantGmbConsent, useRevokeGmbConsent } from "@/hooks/gmb/useGmbAutomation";
import { GMB_CONSENT_TEXT, isAutomationActive, replyModeLabel, replyModeSummary } from "@/lib/gmbConsent";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type { GmbAutomationSettings } from "@/types/gmb";

/**
 * GMB-9D/9G: the location's automated-publishing status and explicit consent controls — entirely
 * separate from `AutomationForm` (the legacy `status`/rating-range kill switch, still saved through
 * its own PUT). This section only ever reads `reply_mode`/`automation_consent` and writes through the
 * two dedicated consent endpoints (`grantAutomationConsent`/`revokeAutomationConsent`) — never the
 * generic settings PUT, which cannot grant `AUTO_4_5` at all.
 *
 * Deliberately does not decide anything: whether a review is eligible, whether consent is legally
 * active, or whether a publish is safe are all backend calls — this only presents `reply_mode`/
 * `automation_consent` as returned, and submits the owner's two possible actions (grant/revoke).
 */
export function AutomationStatus({ locationId }: { locationId: string }) {
  const query = useGmbAutomation(locationId);

  if (query.isPending) return <GmbLoading rows={2} label="Loading automated publishing status" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;

  return <AutomationStatusInner locationId={locationId} settings={query.data} />;
}

function AutomationStatusInner({ locationId, settings }: { locationId: string; settings: GmbAutomationSettings }) {
  const grant = useGrantGmbConsent(locationId);
  const revoke = useRevokeGmbConsent(locationId);
  const [grantOpen, setGrantOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);

  const active = isAutomationActive(settings.reply_mode, settings.automation_consent);
  const consent = settings.automation_consent;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Badge variant="outline" className="gap-1.5 border-success/40 bg-success/10 text-emerald-800 dark:text-success">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Automation is ON for this location
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1.5 text-muted-foreground">
            <ShieldOff className="size-3.5" aria-hidden="true" />
            {replyModeLabel(settings.reply_mode)}
          </Badge>
        )}
      </div>

      <p className="text-sm">{replyModeSummary(settings.reply_mode)}</p>

      {/* Explanatory copy — always shown, whatever the current mode, so the owner understands what
          turning it on would (or does) mean, per brief §10. */}
      <ul className="space-y-1.5 rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
        <li className="flex items-start gap-2">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>4–5★ reviews can receive automatic replies — generated, validated and published without you reviewing each one.</span>
        </li>
        <li className="flex items-start gap-2">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>4–5★ ratings left with no written comment can also receive an automatic reply — Sendlo never invents details about your business to fill one in.</span>
        </li>
        <li className="flex items-start gap-2">
          <ShieldOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>1–3★ reviews are prepared for your review and are not automatically published — you always decide whether to approve and publish those.</span>
        </li>
        <li className="flex items-start gap-2">
          <ShieldOff className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>Once a 4–5★ reply passes validation there is no waiting period before it&apos;s published — turning this on takes effect immediately for eligible reviews.</span>
        </li>
      </ul>

      {/* Google account authorization vs. Sendlo automation consent are two separate things — connecting
          your Google account never itself enables automatic replies. */}
      <p className="rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground">
        Connecting your Google account only lets Sendlo read and reply to reviews when <em>you</em> choose to. It does
        not by itself turn on automatic replies — that requires the separate consent below. Sendlo is not endorsed by
        or affiliated with Google.
      </p>

      {grant.isError && <ErrorBanner message={gmbErrorMessage(grant.error)} />}
      {revoke.isError && <ErrorBanner message={gmbErrorMessage(revoke.error)} />}

      <section aria-labelledby="gmb-consent-heading" className="rounded-xl border border-border p-3">
        <h4 id="gmb-consent-heading" className="text-xs font-semibold">
          Automation consent
        </h4>
        {consent ? (
          <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
            <div>
              <dt className="inline font-medium text-foreground">Granted: </dt>
              <dd className="inline">{formatDateTime(consent.granted_at) ?? "Unknown"}</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Effective from: </dt>
              <dd className="inline">{formatDateTime(consent.effective_from) ?? "Unknown"}</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Consent version acknowledged: </dt>
              <dd className="inline">{consent.consent_text_version}</dd>
            </div>
            {consent.revoked_at && (
              <div>
                <dt className="inline font-medium text-foreground">Revoked: </dt>
                <dd className="inline">{formatDateTime(consent.revoked_at) ?? "Unknown"}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">No consent has been granted for this location yet.</p>
        )}

        <div className="mt-3">
          {active ? (
            <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => setRevokeOpen(true)}>
              {revoke.isPending ? "Revoking…" : "Revoke automation consent"}
            </Button>
          ) : (
            <Button size="sm" disabled={grant.isPending} onClick={() => setGrantOpen(true)}>
              {grant.isPending ? "Granting…" : "Grant automation consent"}
            </Button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={grantOpen}
        onOpenChange={(open) => {
          if (!open && !grant.isPending) setGrantOpen(false);
        }}
        title="Turn on automatic replies for this location?"
        description={
          <span className="block space-y-2 text-left">
            <span className="block">{GMB_CONSENT_TEXT}</span>
            <span className="block text-[11px] text-muted-foreground">
              Consent version: {settings.current_consent_text_version}
            </span>
          </span>
        }
        confirmLabel={grant.isPending ? "Granting…" : "I agree — turn on automatic replies"}
        loading={grant.isPending}
        onConfirm={() => {
          // GMB-9H/9I: always the LIVE value from the freshest settings response in hand — never a
          // frontend literal, and never `consent.consent_text_version` (that field, when present, is
          // a frozen historical record of a PAST grant — see `GmbAutomationConsent
          // .consent_text_version`'s own docstring). This is a deliberate, explicit user action only
          // (the grant button itself opened this dialog); nothing here ever auto-grants.
          grant.mutate(
            { consent_text_version: settings.current_consent_text_version },
            { onSettled: () => setGrantOpen(false) },
          );
        }}
      />

      <ConfirmDialog
        open={revokeOpen}
        onOpenChange={(open) => {
          if (!open && !revoke.isPending) setRevokeOpen(false);
        }}
        title="Revoke automation consent?"
        description="This stops all automatic 4–5★ replies for this location immediately. Reviews will only receive suggestions for your manual review from now on."
        destructive
        confirmLabel={revoke.isPending ? "Revoking…" : "Revoke consent"}
        loading={revoke.isPending}
        onConfirm={() => {
          revoke.mutate(undefined, { onSettled: () => setRevokeOpen(false) });
        }}
      />
    </div>
  );
}
