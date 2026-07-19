"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { instagramService } from "@/services/instagram.service";
import { qk } from "@/lib/query-keys";

type State =
  | { kind: "processing" }
  | { kind: "success"; username: string | null }
  | { kind: "failed"; message: string };

export function OAuthCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ kind: "processing" });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const code = searchParams.get("code") ?? undefined;
    const oauthState = searchParams.get("state") ?? undefined;
    const error = searchParams.get("error") ?? undefined;
    const errorDescription = searchParams.get("error_description") ?? undefined;

    (async () => {
      // Every branch of this endpoint is HTTP 200 — the outcome lives in the
      // envelope's data/message, never the status code. Guide §02.
      const envelope = await instagramService.oauthCallback({
        code,
        state: oauthState,
        error,
        error_description: errorDescription,
      });

      queryClient.invalidateQueries({ queryKey: qk.instagramStatus });
      queryClient.invalidateQueries({ queryKey: qk.instagramAccounts });

      if (envelope.success && envelope.data) {
        setState({ kind: "success", username: envelope.data.username });
      } else {
        setState({ kind: "failed", message: envelope.message || "Instagram connection was not completed" });
      }
    })().catch(() => {
      setState({ kind: "failed", message: "Something went wrong while connecting Instagram" });
    });
  }, [searchParams, queryClient]);

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {state.kind === "processing" && (
        <>
          <Loader2 className="size-8 animate-spin text-primary" />
          <div>
            <h1 className="font-heading text-lg font-semibold">Connecting your Instagram account…</h1>
            <p className="text-sm text-muted-foreground">This only takes a moment.</p>
          </div>
        </>
      )}

      {state.kind === "success" && (
        <>
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/10">
            <CheckCircle2 className="size-7 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h1 className="font-heading text-lg font-semibold">Instagram connected</h1>
            <p className="text-sm text-muted-foreground">
              {state.username ? `@${state.username} is now connected to Sendlo.` : "Your account is now connected to Sendlo."}
            </p>
          </div>
          <Button onClick={() => router.push("/dashboard/instagram-accounts")}>Continue</Button>
        </>
      )}

      {state.kind === "failed" && (
        <>
          <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10">
            <XCircle className="size-7 text-destructive" />
          </div>
          <div>
            <h1 className="font-heading text-lg font-semibold">Connection not completed</h1>
            <p className="text-sm text-muted-foreground">{state.message}</p>
          </div>
          <Button variant="outline" onClick={() => router.push("/dashboard/instagram-accounts")}>
            Back to Instagram Accounts
          </Button>
        </>
      )}
    </div>
  );
}
