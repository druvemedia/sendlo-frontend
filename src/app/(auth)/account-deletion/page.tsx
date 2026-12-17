"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useDeletionInfo } from "@/hooks/auth/useAccountDeletion";
import {
  DELETION_PROGRESS_LABELS,
  DELETION_STATUS_LABELS,
  cancelWindowRemainingMs,
  deletionStatusPageUrl,
  formatRemaining,
  clearDeletionReceipt,
  isDeletionUnavailable,
  readDeletionReceipt,
  type DeletionReceipt,
} from "@/lib/accountDeletion";
import { tokenStorage } from "@/lib/tokenStorage";
import { useAuthStore } from "@/store/authStore";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Public page (no session needed). Reached right after an in-app deletion request — the backend has already revoked
 * every session, so this page drops the local tokens (no logout call, no refresh) and shows the request as the backend
 * returned it — or from the login screen, to find the status page. Status and cancellation continue on auth-service's
 * hosted page (OTP-verified), because the app no longer has a session to ask with.
 */
export default function AccountDeletionPage() {
  const [receipt] = useState<DeletionReceipt | null>(() => readDeletionReceipt());
  const queryClient = useQueryClient();
  const info = useDeletionInfo(!receipt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!receipt) return;
    // The server already revoked every session: drop ours locally, without a logout call or a refresh attempt.
    useAuthStore.getState().clear();
    tokenStorage.clear();
    queryClient.clear();
    return () => clearDeletionReceipt();
  }, [receipt, queryClient]);

  useEffect(() => {
    if (!receipt) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [receipt]);

  const statusLink = (
    <a href={deletionStatusPageUrl()} className="text-sm font-medium underline">
      Check the status or cancel the request
    </a>
  );

  if (receipt) {
    const r = receipt.request;
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold tracking-tight">Account deletion requested</h1>
        <p className="text-sm text-muted-foreground">
          You&apos;ve been signed out on every device. Your account isn&apos;t deleted yet — the steps below say where
          your request is.
        </p>
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd className="font-medium">{DELETION_STATUS_LABELS[r.status] ?? r.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Requested</dt>
            <dd>{formatDateTime(r.requested_at)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">You can cancel until</dt>
            <dd>
              {formatDateTime(r.cancel_until)}
              <span role="timer" className="block text-xs text-muted-foreground">
                {formatRemaining(cancelWindowRemainingMs(receipt, now))}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Reviewed by Sendlo by</dt>
            <dd>{formatDateTime(r.deadline_at)}</dd>
          </div>
        </dl>
        {r.progress.length > 0 && (
          <ul aria-label="Progress" className="divide-y divide-border text-sm">
            {r.progress.map((p) => (
              <li key={p.code} className="flex justify-between gap-4 py-1.5">
                <span>{p.label}</span>
                <span className="text-muted-foreground">{DELETION_PROGRESS_LABELS[p.state] ?? p.state}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground">
          You&apos;ll get an email at each step. To check where your request is, or to cancel it while you still can,
          confirm it&apos;s you with a code on the status page.
        </p>
        {statusLink}
      </div>
    );
  }

  if (info.isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (isDeletionUnavailable(info.error) || !info.data) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold tracking-tight">Account deletion</h1>
        <p className="text-sm text-muted-foreground">Account deletion isn&apos;t available right now.</p>
        <Link href="/login" className="text-sm underline">
          Back to sign in
        </Link>
      </div>
    );
  }
  // Reached without a request from this tab: straight from a link (e.g. a store listing), from the sign-in screen, or
  // after a refresh (the receipt is never persisted). The hosted page handles all three: a new request, its status,
  // and cancellation, each confirmed with a code — so nothing here claims a request exists or what state it is in.
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Account deletion</h1>
      <p className="text-sm text-muted-foreground">
        You can ask for your Sendlo account to be deleted without signing in. You&apos;ll confirm it&apos;s you with a
        code sent to your email address or mobile number.
      </p>
      <p className="text-sm text-muted-foreground">
        If you already asked, you can&apos;t sign in while the request is open. Check where it is, or cancel it within the
        cancellation period, on the same page.
      </p>
      <a href={deletionStatusPageUrl()} className="text-sm font-medium underline">
        Request deletion, or check or cancel a request
      </a>
      <div>
        <Link href="/login" className="text-sm underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
