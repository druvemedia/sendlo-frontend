"use client";

import { useGoogleLogin } from "@react-oauth/google";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { GOOGLE_CLIENT_ID, getGoogleRedirectUri } from "@/config/env";

interface GoogleSignInButtonProps {
  disabled?: boolean;
}

// Authorization-code flow (not the client-side ID-token "One Tap" flow) —
// exchanges a `code` with our own backend, which does the token exchange
// server-side with its client_secret. Guide §01 §4. redirect_uri must match
// exactly what's configured on the "Web application" OAuth client.
//
// ux_mode:"redirect" navigates the whole page to Google's consent screen, so
// onSuccess here never fires in this tab — Google redirects back to
// redirect_uri with ?code=... in the query string instead. See
// src/app/(auth)/google/callback/page.tsx, which reads it and calls the
// backend.
export function GoogleSignInButton({ disabled }: GoogleSignInButtonProps) {
  const redirectUri = getGoogleRedirectUri();

  const login = useGoogleLogin({
    flow: "auth-code",
    ux_mode: "redirect",
    redirect_uri: redirectUri,
    onError: () => toast.error("Google sign-in was cancelled or failed."),
  });

  if (!GOOGLE_CLIENT_ID) {
    return (
      <Tooltip>
        <TooltipTrigger render={<span className="inline-block w-full" />}>
          <Button variant="outline" className="h-9 w-full" disabled>
            <GoogleMark />
            Continue with Google
          </Button>
        </TooltipTrigger>
        <TooltipContent>Google sign-in isn&apos;t configured for this environment yet.</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="h-9"
      disabled={disabled}
      onClick={() => login()}
    >
      <GoogleMark />
      Continue with Google
    </Button>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4">
      <path
        fill="currentColor"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="currentColor"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="currentColor"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93z"
      />
      <path
        fill="currentColor"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
