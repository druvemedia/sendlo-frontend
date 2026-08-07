"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { instagram } from "@/api/instagram";
import { qk } from "@/lib/queryKeys";

type Result = "loading" | "success" | "denied" | "error";

/**
 * Public route — matches NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH. No auth guard: Meta redirects
 * the browser here directly, which may be a context with no app session at all (docs §16.5).
 * GET /oauth/callback is ALWAYS HTTP 200 regardless of outcome — branch on the resolved value's
 * shape, never a try/catch, per docs §5/§16.5.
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
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    instagram
      .handleCallback({
        code: searchParams.get("code") ?? undefined,
        state: searchParams.get("state") ?? undefined,
        error: searchParams.get("error") ?? undefined,
        error_description: searchParams.get("error_description") ?? undefined,
      })
      .then((data) => {
        if (data && "id" in data) {
          setResult("success");
          qc.invalidateQueries({ queryKey: qk.instagramStatus });
          qc.invalidateQueries({ queryKey: qk.instagramAccounts });
          setTimeout(() => router.replace("/dashboard"), 1400);
        } else if (data && "error" in data) {
          setResult("denied");
          setMessage(data.error_description ?? "Instagram connection was cancelled.");
        } else {
          setResult("error");
        }
      })
      .catch(() => setResult("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <CallbackShell result={result} message={message} />;
}

function CallbackShell({ result, message }: { result: Result; message?: string | null }) {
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
        {(result === "denied" || result === "error") && <XCircle className="size-6 text-destructive" />}
      </div>

      <div className="max-w-sm space-y-1.5">
        <h1 className="text-lg font-semibold tracking-tight">
          {result === "loading" && "Connecting your Instagram account…"}
          {result === "success" && "Instagram connected"}
          {result === "denied" && "Connection cancelled"}
          {result === "error" && "Something went wrong"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {result === "loading" && "Hang tight, this only takes a moment."}
          {result === "success" && "Redirecting you to your dashboard…"}
          {result === "denied" && (message ?? "You cancelled the connection. You can try again anytime.")}
          {result === "error" && "We couldn't complete the connection. Please try again."}
        </p>
      </div>

      {(result === "denied" || result === "error") && (
        <Button render={<Link href="/dashboard" />}>Back to dashboard</Button>
      )}
    </div>
  );
}
