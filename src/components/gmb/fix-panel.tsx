"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles, PenLine, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  useApproveFix,
  useCreateFix,
  useEditFix,
  useFixDecision,
  useFixQuota,
  useLocationFixes,
  useRegenerateFix,
} from "@/hooks/gmb/useGmbFixes";
import {
  DESCRIPTION_MAX,
  FIX_STATUS_LABELS,
  canStartNewFix,
  fixFailureMessage,
  fixRequestError,
  formatUtcDate,
  isGoogleAuthFailure,
  latestFixFor,
  liveDescriptionIssues,
  proposalIdentity,
} from "@/lib/gmbFix";
import { qk } from "@/lib/queryKeys";
import type { GmbAuditAction, GmbAuditFix } from "@/types/gmb";

const PROGRESS: Array<{ status: string; label: string }> = [
  { status: "APPROVED", label: "Approved" },
  { status: "EXECUTING", label: "Sending to Google" },
  { status: "ACCEPTED_PENDING_GOOGLE", label: "Waiting for Google's review" },
  { status: "APPLIED", label: "Live on Google" },
];

/**
 * GMB-AUTOFIX-P2 FixPanel: draft (AI or own words), review current vs proposed, edit, explicitly consent and
 * approve, then follow progress. Nothing is published until the owner approves; after approval only Sendlo's
 * fix worker sends the exact approved text to Google, and the card says so step by step.
 */
export function FixPanel({
  action,
  locationId,
  onReconnect,
}: {
  action: GmbAuditAction;
  locationId: string;
  onReconnect: () => void;
}) {
  const fixes = useLocationFixes(locationId);
  const quota = useFixQuota(locationId);
  const fix = latestFixFor(fixes.data, action.id);
  const create = useCreateFix();
  const [writing, setWriting] = useState(false);
  const [ownText, setOwnText] = useState("");
  const qc = useQueryClient();
  const authFailed = isGoogleAuthFailure(create.error, fix);
  useEffect(() => {
    // A dead Google grant disconnects the account on the backend: refresh it so the workspace shows "reconnect".
    if (authFailed) void qc.invalidateQueries({ queryKey: qk.gmbAccounts });
  }, [authFailed, qc]);

  if (fixes.isPending) {
    return (
      <section aria-label="Fix with Sendlo" aria-busy="true" className="mt-3 rounded-xl border border-border/70 bg-muted/30 p-3">
        <p className="text-xs text-muted-foreground">Loading…</p>
      </section>
    );
  }

  const startNew = canStartNewFix(fix);
  const quotaLine = quota.data
    ? `${quota.data.remaining} of ${quota.data.limit} AI drafts left this month · resets ${formatUtcDate(quota.data.resets_at)} (UTC)`
    : null;

  return (
    <section aria-label="Fix with Sendlo" className="mt-3 rounded-xl border border-border/70 bg-muted/30 p-3 space-y-3">
      <p className="text-xs font-medium">Fix this in Sendlo</p>

      {fix && !startNew ? (
        <FixState fix={fix} onReconnect={onReconnect} />
      ) : (
        <div className="space-y-2">
          {fix && (
            <p className="text-xs text-muted-foreground">
              Last draft: {FIX_STATUS_LABELS[fix.status] ?? fix.status}
              {fix.status === "FAILED" && ` — ${fixFailureMessage(fix.execution.failure_code)}`}
            </p>
          )}
          {fix && isGoogleAuthFailure(null, fix) && <ReconnectButton onReconnect={onReconnect} />}
          <p className="text-xs text-muted-foreground">
            Sendlo drafts a description from your Google profile and the business details you gave Sendlo. Nothing is
            published until you approve the exact text.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={create.isPending || quota.data?.remaining === 0}
              onClick={() => create.mutate({ actionId: action.id, source: "AI", idempotencyKey: crypto.randomUUID() })}
            >
              {create.isPending && create.variables?.source === "AI" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="size-3.5" aria-hidden="true" />
              )}
              Draft with AI
            </Button>
            <Button size="sm" variant="outline" disabled={create.isPending} onClick={() => setWriting((v) => !v)}>
              <PenLine className="size-3.5" aria-hidden="true" /> Write it myself
            </Button>
          </div>
          {quotaLine && <p className="text-xs text-muted-foreground">{quotaLine}</p>}
          {writing && (
            <DescriptionEditor
              value={ownText}
              onChange={setOwnText}
              submitLabel="Save as proposal"
              pending={create.isPending}
              onSubmit={() =>
                create.mutate(
                  { actionId: action.id, source: "OWNER", text: ownText },
                  { onSuccess: () => { setWriting(false); setOwnText(""); } },
                )
              }
            />
          )}
        </div>
      )}

      {create.isError && <RequestError error={create.error} onReconnect={onReconnect} />}
    </section>
  );
}

function FixState({ fix, onReconnect }: { fix: GmbAuditFix; onReconnect: () => void }) {
  const status = fix.status;
  if (status === "GENERATING") {
    return (
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Drafting your description…
      </p>
    );
  }
  if (status === "PROPOSED") {
    // Audit M1: consent belongs to ONE exact proposal. Keying by id + version + text hash remounts the review (all
    // local state, consent included, starts fresh) whenever a regenerated, replaced or edited proposal arrives.
    return <ProposalReview key={proposalIdentity(fix)} fix={fix} onReconnect={onReconnect} />;
  }
  if (["APPROVED", "EXECUTING", "UNKNOWN", "ACCEPTED_PENDING_GOOGLE", "APPLIED"].includes(status)) {
    return <Progress fix={fix} onReconnect={onReconnect} />;
  }
  return <Outcome fix={fix} onReconnect={onReconnect} />;
}

function Comparison({ fix, proposed }: { fix: GmbAuditFix; proposed: string | null }) {
  if (!fix.content_available || !fix.values) {
    return <p className="text-xs text-muted-foreground">The text is no longer stored (Google&apos;s 30-day limit).</p>;
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div>
        <p className="text-xs font-medium">Now on Google</p>
        <p className="mt-1 whitespace-pre-wrap rounded-lg bg-background p-2 text-xs" data-testid="fix-current">
          {fix.values.current || <span className="text-muted-foreground">(no description)</span>}
        </p>
      </div>
      <div>
        <p className="text-xs font-medium">Proposed — not published</p>
        <p className="mt-1 whitespace-pre-wrap rounded-lg bg-background p-2 text-xs" data-testid="fix-proposed">
          {proposed}
        </p>
      </div>
    </div>
  );
}

function ProposalReview({ fix, onReconnect }: { fix: GmbAuditFix; onReconnect: () => void }) {
  const proposed = fix.values?.proposed ?? "";
  const identity = proposalIdentity(fix);
  const [draft, setDraft] = useState(proposed);
  const [editing, setEditing] = useState(false);
  // Consent is recorded FOR an identity and only counts while that identity is still the one shown (defence in
  // depth on top of the key above): a new id, version or text hash always means "not yet approved".
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const consent = consentFor === identity;
  const setConsent = (checked: boolean) => setConsentFor(checked ? identity : null);
  const edit = useEditFix();
  const approve = useApproveFix();
  const regenerate = useRegenerateFix();
  const decide = useFixDecision();
  const dirty = editing && draft.trim() !== proposed.trim();
  const busy = edit.isPending || approve.isPending || regenerate.isPending || decide.isPending;
  const error = edit.error ?? approve.error ?? regenerate.error ?? decide.error;
  const consentId = `fix-consent-${fix.id}`;

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{FIX_STATUS_LABELS.PROPOSED}</p>
      <Comparison fix={fix} proposed={proposed} />
      {fix.proposal_expires_at && (
        <p className="text-xs text-muted-foreground">
          This draft expires on {formatUtcDate(fix.proposal_expires_at)} (UTC) if you don&apos;t approve it.
        </p>
      )}
      {editing ? (
        <DescriptionEditor
          value={draft}
          onChange={setDraft}
          submitLabel="Save changes"
          pending={edit.isPending}
          onSubmit={() => edit.mutate({ fix, text: draft }, { onSuccess: () => { setEditing(false); setConsent(false); } })}
          onCancel={() => { setEditing(false); setDraft(proposed); }}
        />
      ) : (
        fix.allowed.edit && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setDraft(proposed); setEditing(true); }}>
            Edit text
          </Button>
        )
      )}
      {fix.allowed.approve && !editing && (
        <div className="space-y-2 rounded-lg border border-border p-2">
          <label htmlFor={consentId} className="flex items-start gap-2 text-xs">
            <input
              id={consentId}
              type="checkbox"
              className="mt-0.5"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>I approve Sendlo publishing exactly this text as my business description on Google.</span>
          </label>
          <Button size="sm" disabled={!consent || busy || dirty} onClick={() => approve.mutate(fix)}>
            {approve.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Approve and publish
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {fix.allowed.regenerate && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => regenerate.mutate(fix)}>
            New AI draft
          </Button>
        )}
        {fix.allowed.reject && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => decide.mutate({ fix, decision: "reject" })}>
            Reject
          </Button>
        )}
      </div>
      {error && <RequestError error={error} onReconnect={onReconnect} />}
    </div>
  );
}

function Progress({ fix, onReconnect }: { fix: GmbAuditFix; onReconnect: () => void }) {
  const decide = useFixDecision();
  const current = fix.status === "UNKNOWN" ? "EXECUTING" : fix.status;
  const reached = PROGRESS.findIndex((s) => s.status === current);
  return (
    <div className="space-y-2">
      <ol aria-label="Progress" className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {PROGRESS.map((step, i) => (
          <li key={step.status} aria-current={i === reached ? "step" : undefined}
              className={i <= reached ? "font-medium" : "text-muted-foreground"}>
            {i + 1}. {step.label}
          </li>
        ))}
      </ol>
      <p role="status" className="text-xs text-muted-foreground">
        {FIX_STATUS_LABELS[fix.status] ?? fix.status}
        {fix.status === "APPLIED" && " — the next audit will confirm the item is fixed."}
        {fix.status === "ACCEPTED_PENDING_GOOGLE" && " Google may take some time; Sendlo keeps checking."}
      </p>
      {fix.status === "APPROVED" && fix.allowed.cancel && (
        <Button size="sm" variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ fix, decision: "cancel" })}>
          Cancel
        </Button>
      )}
      {decide.isError && <RequestError error={decide.error} onReconnect={onReconnect} />}
    </div>
  );
}

function Outcome({ fix, onReconnect }: { fix: GmbAuditFix; onReconnect: () => void }) {
  const decide = useFixDecision();
  const regenerate = useRegenerateFix();
  const authFailed = isGoogleAuthFailure(null, fix);
  const message =
    fix.status === "STALE"
      ? "Your description changed on Google after this draft was made, so Sendlo didn't overwrite it. Make a new draft from the current text."
      : fix.status === "REVERTED_BY_GOOGLE"
        ? "Google didn't keep this change. Sendlo won't send it again automatically."
        : fix.status === "FAILED"
          ? fixFailureMessage(fix.execution.failure_code)
          : FIX_STATUS_LABELS[fix.status] ?? fix.status;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium">{FIX_STATUS_LABELS[fix.status] ?? fix.status}</p>
      <p role="alert" className="text-xs text-muted-foreground">{message}</p>
      <div className="flex flex-wrap gap-2">
        {authFailed && <ReconnectButton onReconnect={onReconnect} />}
        {fix.allowed.retry && (
          <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ fix, decision: "retry" })}>
            Try again
          </Button>
        )}
        {fix.allowed.regenerate && (
          <Button size="sm" variant="outline" disabled={regenerate.isPending} onClick={() => regenerate.mutate(fix)}>
            New AI draft
          </Button>
        )}
        {fix.allowed.reject && (
          <Button size="sm" variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ fix, decision: "reject" })}>
            Dismiss draft
          </Button>
        )}
      </div>
      {(decide.error ?? regenerate.error) && <RequestError error={decide.error ?? regenerate.error} onReconnect={onReconnect} />}
    </div>
  );
}

function DescriptionEditor({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  pending,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  pending: boolean;
}) {
  const issues = useMemo(() => liveDescriptionIssues(value), [value]);
  const length = value.trim().length;
  return (
    <div className="space-y-1">
      <label className="block text-xs font-medium" htmlFor="fix-description-editor">Business description</label>
      <Textarea id="fix-description-editor" rows={5} value={value} onChange={(e) => onChange(e.target.value)} />
      <p className={length > DESCRIPTION_MAX ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {length} / {DESCRIPTION_MAX} characters
      </p>
      {issues.length > 0 && (
        <ul aria-label="Description issues" className="list-disc pl-5 text-xs text-destructive">
          {issues.map((i) => <li key={i.code}>{i.message}</li>)}
        </ul>
      )}
      <div className="flex gap-2">
        <Button size="sm" disabled={pending || issues.length > 0} onClick={onSubmit}>
          {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {submitLabel}
        </Button>
        {onCancel && <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  );
}

function ReconnectButton({ onReconnect }: { onReconnect: () => void }) {
  return (
    <Button size="sm" onClick={onReconnect}>
      <Unplug className="size-3.5" aria-hidden="true" /> Reconnect Google
    </Button>
  );
}

function RequestError({ error, onReconnect }: { error: unknown; onReconnect: () => void }) {
  const auth = isGoogleAuthFailure(error);
  return (
    <div role="alert" className="space-y-1 text-xs text-destructive">
      <p>{fixRequestError(error)}</p>
      {auth && <ReconnectButton onReconnect={onReconnect} />}
    </div>
  );
}
