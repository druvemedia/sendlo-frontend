"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SendloMark } from "@/components/shared/sendlo-mark";
import { useConnectGmb } from "@/hooks/gmb/useConnectGmb";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { qk } from "@/lib/queryKeys";
import type { GmbConnectFailReason } from "@/types/gmb";

type Result = "loading" | "success" | "failed";

const REASON_COPY: Record<GmbConnectFailReason, string> = {
  denied: "You cancelled the Google connection. You can try again anytime.",
  oauth_error: "Google couldn't complete the connection due to an unexpected error. Please try again.",
  invalid_state: "This connection link has expired or was already used. Please start again.",
  gmb_already_connected:
    "This Google account is already connected to another Sendlo account. Disconnect it there first, or use a different Google account.",
  token_exchange_failed: "Google couldn't be reached to finish connecting. Please try again in a moment.",
};

const FALLBACK_COPY = "We couldn't complete the connection. Please try again.";

/** `reason` comes from the URL, so it's untrusted: only a known own-key selects copy (an inherited
 * key like "constructor" or an arbitrary string falls back), and the raw value is never rendered. */
function copyForReason(reason: string | null): string {
  return reason && Object.prototype.hasOwnProperty.call(REASON_COPY, reason)
    ? REASON_COPY[reason as GmbConnectFailReason]
    : FALLBACK_COPY;
}

/**
 * Public route (outside `(protected)`). Google redirects the browser to the backend's
 * `GET /gmb/oauth/callback`, which completes the whole exchange server-side and 302s onward to THIS
 * page with only `?gmb=connected` or `?gmb=failed&reason=…` (contract §3) — never a code or token.
 * This page never calls the backend to interpret that flag and never reads anything but `gmb`/`reason`.
 */
export default function GmbCallbackPage() {
  return (
    <Suspense fallback={<CallbackShell result="loading" reason={null} />}>
      <GmbCallbackInner />
    </Suspense>
  );
}

function GmbCallbackInner() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const router = useRouter();
  const [result, setResult] = useState<Result>("loading");

  const reason = searchParams.get("reason");
  const gmbParam = searchParams.get("gmb");

  useEffect(() => {
    if (gmbParam === "connected") {
      qc.invalidateQueries({ queryKey: qk.gmbAccounts });
      setResult("success");
      const timer = setTimeout(() => router.replace("/dashboard"), 1400);
      return () => clearTimeout(timer);
    }
    setResult("failed");
  }, [gmbParam, qc, router]);

  return <CallbackShell result={result} reason={reason} />;
}

function CallbackShell({ result, reason }: { result: Result; reason: string | null }) {
  const connect = useConnectGmb();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <div className="flex items-center gap-2.5">
        <SendloMark className="size-7" />
        <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>
      </div>

      <div className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
        {result === "loading" && <Loader2 className="size-6 animate-spin" aria-hidden="true" />}
        {result === "success" && <CheckCircle2 className="size-6 text-success" aria-hidden="true" />}
        {result === "failed" && <XCircle className="size-6 text-destructive" aria-hidden="true" />}
      </div>

      <div className="max-w-sm space-y-1.5" role="status" aria-live="polite">
        <h1 className="text-lg font-semibold tracking-tight">
          {result === "loading" && "Connecting your Google account…"}
          {result === "success" && "Google account connected"}
          {result === "failed" && "Connection failed"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {result === "loading" && "Hang tight, this only takes a moment."}
          {result === "success" && "Redirecting you to your dashboard…"}
          {result === "failed" && copyForReason(reason)}
        </p>
      </div>

      {result === "failed" && (
        <div className="flex max-w-sm flex-col items-center gap-3">
          {connect.error != null && <ErrorBanner message={gmbErrorMessage(connect.error)} />}
          <div className="flex items-center gap-2">
            <Button disabled={connect.isPending} onClick={connect.start}>
              {connect.isPending ? "Starting connect…" : "Try connecting again"}
            </Button>
            <Button variant="outline" render={<Link href="/dashboard" />}>
              Back to dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
