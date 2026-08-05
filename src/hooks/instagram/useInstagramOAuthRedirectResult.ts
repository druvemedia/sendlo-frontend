"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk } from "@/lib/query-keys";

// Handles the ?instagram=<outcome> query param a backend redirect lands the
// user on after Meta's OAuth round trip — see the backend contract this
// requires in the accompanying report. Meta currently redirects straight to
// instagram-service's own /oauth/callback (confirmed live: the
// authorization_url's own redirect_uri is https://www.predo.one/api/v1/oauth/callback),
// a different origin with no React app mounted, so nothing client-side can
// intercept that hop — the backend must 302 back here with the outcome
// encoded in the URL. This hook is what runs once that redirect lands.
export type InstagramOAuthRedirectOutcome =
  | "connected"
  | "denied"
  | "personal_account"
  | "invalid_state"
  | "missing_params"
  | "already_connected"
  | "error";

// "connected" is the single most emotionally significant moment in onboarding
// (the hardest technical step in the product) — it gets a description tied to
// the next step, not just the same-weight one-liner every other toast gets
// (FOUNDER_REVIEW.md, "undersold acknowledgment" finding).
const OUTCOME_TOAST: Record<InstagramOAuthRedirectOutcome, (message: string | null) => void> = {
  connected: (username) =>
    toast.success(username ? `Instagram connected — @${username}` : "Instagram connected", {
      description: "You're ready to create your first automation.",
    }),
  denied: () => toast.error("Instagram connection was cancelled."),
  personal_account: () =>
    toast.error("That's a personal account. Connect a Business or Creator account to use Sendlo."),
  invalid_state: () => toast.error("That connection attempt expired or was invalid — please try again."),
  missing_params: () => toast.error("Instagram didn't return the expected information — please try again."),
  already_connected: () => toast("This Instagram account is already connected."),
  error: (message) => toast.error(message || "Couldn't connect your Instagram account. Please try again."),
};

export function useInstagramOAuthRedirectResult() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    const outcome = searchParams.get("instagram") as InstagramOAuthRedirectOutcome | null;
    if (!outcome) return;
    handled.current = true;

    const username = searchParams.get("username");
    const message = searchParams.get("message");
    (OUTCOME_TOAST[outcome] ?? OUTCOME_TOAST.error)(outcome === "connected" ? username : message);

    if (outcome === "connected" || outcome === "already_connected") {
      qc.invalidateQueries({ queryKey: qk.instagramStatus });
      qc.invalidateQueries({ queryKey: qk.instagramAccounts });
      qc.invalidateQueries({ queryKey: qk.me });
    }

    // Strip the query params so a refresh/back-navigation doesn't re-fire the
    // toast or re-invalidate every time this page is revisited.
    router.replace(pathname, { scroll: false });
  }, [searchParams, router, pathname, qc]);
}
