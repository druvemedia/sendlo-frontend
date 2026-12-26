"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { resendRefresh } from "@/services/refresh";
import { useAuthStore } from "@/store/authStore";

/**
 * Shown when the answer to renewing the session never arrived. Sending the same token again ends the session if the
 * backend did get it the first time, so that is never done automatically (services/refresh.ts): the user decides.
 */
export function SessionInterrupted() {
  const interrupted = useAuthStore((s) => s.interrupted);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!interrupted) return null;

  async function tryAgain() {
    const signedOut = useAuthStore.getState().status !== "authenticated"; // found while loading the page
    setBusy(true);
    try {
      await resendRefresh();
      if (signedOut) router.push("/dashboard");
      else void queryClient.invalidateQueries();
    } catch {
      // Still no answer: this stays. Refused: signed out, and it disappears.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-4 text-sm shadow-lg"
    >
      <p className="min-w-0 flex-1 basis-64">
        The connection dropped while we were keeping you signed in. Try again, or sign in again if that doesn&apos;t work.
      </p>
      <Button type="button" size="sm" disabled={busy} onClick={() => void tryAgain()}>
        {busy ? "Trying…" : "Try again"}
      </Button>
    </div>
  );
}
