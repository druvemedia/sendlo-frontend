"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { PasswordInput } from "@/components/shared/password-input";
import { useMe } from "@/hooks/auth/useMe";
import { useCreateDeletionRequest, useDeletionInfo, useRequestDeletionOtp } from "@/hooks/auth/useAccountDeletion";
import {
  DELETION_OUTCOME_LABELS,
  DELETION_REASON_MAX,
  deletionReasonLength,
  deletionRequestError,
  saveDeletionReceipt,
} from "@/lib/accountDeletion";

type Method = "password" | "code";

/**
 * Settings → Delete account (Sendlo V1.1). Deletes the SENDLO ACCOUNT. Every consequence shown comes from the
 * backend's `info`; the only text owned here is how to use the screen. On success the backend has revoked every
 * session, so the app hands over to `/account-deletion` (which drops the local tokens) — it never claims anything
 * is deleted: a request is only "requested" until the backend says otherwise.
 */
export function SettingsDeleteAccountPanel() {
  const info = useDeletionInfo();
  const { data: user } = useMe();
  const router = useRouter();
  const otp = useRequestDeletionOtp();
  const create = useCreateDeletionRequest();
  const ids = useId();

  const [method, setMethod] = useState<Method>("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const [understood, setUnderstood] = useState(false);

  if (info.isPending) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6" aria-busy="true">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }
  if (!info.data) return null; // 404 = switched off (the tab is hidden too); any other failure is shown by the page

  const credential = method === "password" ? password.length > 0 : code.trim().length >= 4;
  // The backend checks the reason only after it has used up the code, so a too-long reason blocks both sending and
  // spending a code here.
  const reasonLength = deletionReasonLength(reason);
  const reasonTooLong = reasonLength > DELETION_REASON_MAX;
  const canSubmit = understood && credential && !reasonTooLong && !create.isPending;

  const submit = () => {
    const trimmedReason = reason.trim();
    create.mutate(
      {
        ...(method === "password" ? { password } : { otp_code: code.trim() }),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      },
      {
        onSuccess: (request) => {
          saveDeletionReceipt(request);
          router.replace("/account-deletion");
        },
      },
    );
  };

  const d = info.data;
  return (
    <div className="space-y-5">
      <section aria-labelledby={`${ids}-title`} className="rounded-2xl border border-destructive/30 bg-card p-6">
        <h2 id={`${ids}-title`} className="text-[15px] font-semibold tracking-tight">
          Delete your Sendlo account
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This is about your Sendlo account. It doesn&apos;t delete your Google, Instagram or WhatsApp accounts
          themselves. If you only want Sendlo to stop managing a Google Business Profile, disconnect it in the Google
          Business workspace instead.
        </p>
        <p className="mt-3 text-sm">{d.summary}</p>

        <h3 className="mt-4 text-sm font-semibold">What happens</h3>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {d.timeline.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>

        <h3 className="mt-4 text-sm font-semibold">What is deleted and what is kept</h3>
        <ul className="mt-1 divide-y divide-border text-sm" aria-label="Data categories">
          {d.categories.map((c) => (
            <li key={c.code} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-4">
              <span className="font-medium">{c.label}</span>
              <span className="text-muted-foreground sm:text-right">
                {DELETION_OUTCOME_LABELS[c.outcome] ?? c.outcome}
                {c.note && <span className="block text-xs">{c.note}</span>}
              </span>
            </li>
          ))}
        </ul>

        <h3 className="mt-4 text-sm font-semibold">Billing</h3>
        <p className="mt-1 text-sm text-muted-foreground">{d.billing}</p>
        {d.retention_notice && <p className="mt-3 text-sm text-muted-foreground">{d.retention_notice}</p>}
        {d.support_contact && <p className="mt-3 text-sm text-muted-foreground">Questions: {d.support_contact}</p>}
      </section>

      <section aria-labelledby={`${ids}-confirm`} className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h3 id={`${ids}-confirm`} className="text-[15px] font-semibold tracking-tight">
          Confirm it&apos;s you
        </h3>
        <div className="space-y-1">
          <label htmlFor={`${ids}-reason`} className="block text-xs font-medium">
            Why are you leaving? (optional)
          </label>
          <Textarea
            id={`${ids}-reason`}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={reasonTooLong || undefined}
            aria-describedby={`${ids}-reason-count`}
          />
          <p
            id={`${ids}-reason-count`}
            className={reasonTooLong ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          >
            {reasonTooLong
              ? `Keep it to ${DELETION_REASON_MAX} characters or fewer (now ${reasonLength}). Shorten it before you send or enter a code.`
              : `${reasonLength} / ${DELETION_REASON_MAX} characters`}
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium">Verify with</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name={`${ids}-method`} checked={method === "password"} onChange={() => setMethod("password")} />
            My Sendlo password
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name={`${ids}-method`} checked={method === "code"} onChange={() => setMethod("code")} />
            A code sent to my email (for accounts that sign in with Google or Apple)
          </label>
        </fieldset>

        {method === "password" ? (
          <div className="space-y-1">
            <label htmlFor={`${ids}-password`} className="block text-xs font-medium">
              Password
            </label>
            <PasswordInput
              id={`${ids}-password`}
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              disabled={otp.isPending || reasonTooLong}
              onClick={() => otp.mutate()}
            >
              {otp.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              {otp.isSuccess ? "Send a new code" : "Email me a code"}
            </Button>
            {otp.isSuccess && (
              <p role="status" className="text-xs text-muted-foreground">
                A code was sent to {user?.email ?? "your account email"}.
              </p>
            )}
            {otp.isError && <p role="alert" className="text-xs text-destructive">{deletionRequestError(otp.error)}</p>}
            <label htmlFor={`${ids}-code`} className="block text-xs font-medium">
              Verification code
            </label>
            <Input
              id={`${ids}-code`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="max-w-48"
            />
          </div>
        )}

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
          <span>
            I understand that this requests deletion of my Sendlo account, that I&apos;ll be signed out on every device
            right away, and that the records listed as kept above are not deleted.
          </span>
        </label>

        {create.isError && <ErrorBanner message={deletionRequestError(create.error)} />}

        <Button variant="destructive" disabled={!canSubmit} onClick={submit}>
          {create.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {create.isPending ? "Sending request…" : "Request account deletion"}
        </Button>
      </section>
    </div>
  );
}
