"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/queryKeys";
import { InstagramConnectFailReason } from "@/types/instagram";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";

type Result = "loading" | "success" | "failed";

const REASON_COPY: Record<InstagramConnectFailReason, string> = {
  denied: "You cancelled the Instagram connection. You can try again anytime.",
  oauth_error: "Instagram couldn't complete the connection due to an unexpected error. Please try again.",
  invalid_state: "This connection link has expired or was already used. Please start again from your dashboard.",
  account_type_not_supported:
    "Only Instagram Business or Creator accounts can connect to Sendlo. Switch your account type in Instagram, then try again.",
  token_exchange_failed: "Instagram couldn't be reached to finish connecting. Please try again in a moment.",
  instagram_already_connected:
    "This Instagram account is already connected to another Sendlo workspace. Disconnect it there first, or use a different account.",
  account_limit_reached: "You've reached your plan's limit for connected Instagram accounts.",
};

const FALLBACK_COPY = "We couldn't complete the connection. Please try again.";

/**
 * Public route — matches NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH. No auth guard: the backend redirects
 * the browser here directly, which may be a context with no app session at all (docs §16.5).
 *
 * The backend's GET /oauth/callback is what Meta actually redirects to first — it completes the whole
 * OAuth exchange server-side and always issues an HTTP 302 onward to THIS page, carrying only a bare
 * `?instagram=connected` or `?instagram=failed&reason=...` flag, never a code/token. This page never
 * calls the backend to interpret that flag — it just reads its own URL and refreshes Instagram state.
 */
export default function InstagramCallbackPage() {
  return (
    <Suspense fallback={<CallbackShell result="loading" />}>
      <InstagramCallbackInner />
    </Suspense>
  );
}

function InstagramCallbackInner() {
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const router = useRouter();
  const [result, setResult] = useState<Result>("loading");

  const reasonParam = searchParams.get("reason");
  const reason = (reasonParam as InstagramConnectFailReason | null) ?? null;

  useEffect(() => {
    if (searchParams.get("instagram") === "connected") {
      qc.invalidateQueries({ queryKey: qk.instagramStatus });
      qc.invalidateQueries({ queryKey: qk.instagramAccounts });
      setResult("success");
      setTimeout(() => router.replace("/dashboard"), 1400);
    } else {
      setResult("failed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <CallbackShell result={result} reason={reason} />;
}

function CallbackShell({ result, reason }: { result: Result; reason?: InstagramConnectFailReason | null }) {
  const isLimitReached = reason === "account_limit_reached";
  const message = reason ? (REASON_COPY[reason] ?? FALLBACK_COPY) : FALLBACK_COPY;
  const connect = useConnectInstagram();

  function handleTryAgain() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <div className="flex items-center gap-2.5">
        <span className="flex size-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-primary to-[#0072C6] text-sm font-bold text-primary-foreground">
          S
        </span>
        <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>
      </div>

      <div className="flex size-14 items-center justify-center rounded-full bg-accent text-primary">
        {result === "loading" && <Loader2 className="size-6 animate-spin" />}
        {result === "success" && <CheckCircle2 className="size-6 text-success" />}
        {result === "failed" && <XCircle className="size-6 text-destructive" />}
      </div>

      <div className="max-w-sm space-y-1.5">
        <h1 className="text-lg font-semibold tracking-tight">
          {result === "loading" && "Connecting your Instagram account…"}
          {result === "success" && "Instagram connected"}
          {result === "failed" && (isLimitReached ? "Account limit reached" : "Connection failed")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {result === "loading" && "Hang tight, this only takes a moment."}
          {result === "success" && "Redirecting you to your dashboard…"}
          {result === "failed" && message}
        </p>
      </div>

      {result === "failed" &&
        (isLimitReached ? (
          <div className="flex items-center gap-2">
            <Button render={<Link href="/billing?tab=plans" />}>View plans</Button>
            <Button variant="outline" render={<Link href="/dashboard" />}>
              Back to dashboard
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              disabled={connect.isPending}
              onClick={handleTryAgain}
            >
              {connect.isPending ? "Starting connect…" : "Try connecting again"}
            </Button>
            <Button variant="outline" render={<Link href="/dashboard" />}>
              Back to dashboard
            </Button>
          </div>
        ))}
    </div>
  );
}
