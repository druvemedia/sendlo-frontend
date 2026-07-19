import { Suspense } from "react";
import type { Metadata } from "next";
import { OAuthCallbackHandler } from "@/features/instagram/components/oauth-callback-handler";

export const metadata: Metadata = { title: "Connecting Instagram — Sendlo" };

// Standalone route (no (auth) GuestRoute — the user is authenticated by this
// point and would otherwise be bounced to /dashboard before this ever runs;
// no (dashboard) chrome either — this is a transient redirect target, not a
// page a user navigates to directly). Must exactly match
// NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH / instagram-service's
// META_REDIRECT_URI. Guide §02 instagram-service, §06 §17.6.
export default function InstagramOAuthCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <Suspense>
        <OAuthCallbackHandler />
      </Suspense>
    </div>
  );
}
