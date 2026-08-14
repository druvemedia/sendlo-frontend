"use client";

import { useState } from "react";
import { useGoogleLogin, type CodeResponse } from "@react-oauth/google";
import { Button } from "@/components/ui/button";
import { GoogleGlyph } from "@/components/shared/google-glyph";
import { env } from "@/config/env";
import { useGoogleCallback } from "@/hooks/auth/useGoogleCallback";
import { ApiError } from "@/services/error";

interface GoogleButtonProps {
  label?: string;
  onSuccess: () => void;
}

/**
 * `useGoogleLogin` throws immediately if rendered outside a `GoogleOAuthProvider` — and
 * GoogleAuthProvider deliberately doesn't mount one when NEXT_PUBLIC_GOOGLE_CLIENT_ID is unset
 * (see docs §01 §4 / .env.example: "leave blank to render the Google button disabled instead of
 * broken"). So the hook itself must never be called in the unconfigured case — not just have its
 * result ignored — hence splitting into an outer component that picks whether to mount the real
 * (hook-calling) button at all.
 */
export function GoogleButton(props: GoogleButtonProps) {
  if (!env.googleClientId) {
    return (
      <Button type="button" variant="outline" className="w-full" disabled title="Google sign-in isn't configured yet">
        <GoogleGlyph className="size-4" />
        {props.label ?? "Continue with Google"}
      </Button>
    );
  }
  return <ConfiguredGoogleButton {...props} />;
}

function ConfiguredGoogleButton({ label = "Continue with Google", onSuccess }: GoogleButtonProps) {
  const googleCallback = useGoogleCallback();
  const [error, setError] = useState<string | null>(null);

  const login = useGoogleLogin({
    flow: "auth-code",
    onSuccess: async (response: CodeResponse) => {
      setError(null);
      try {
        await googleCallback.mutateAsync({
          code: response.code,
          // `useGoogleLogin`'s default ux_mode is "popup" — Google Identity Services always uses
          // the literal string "postmessage" as the redirect_uri for popup-based code exchange,
          // never the app's own callback URL. Sending anything else here makes the backend's
          // server-side token exchange with Google fail with a redirect_uri mismatch (surfaces as
          // a 502 from POST /auth/google/callback, per docs/frontend-integration/02-api-reference.md).
          redirect_uri: "postmessage",
        });
        onSuccess();
      } catch (err) {
        // 409 = the email belongs to an existing unverified account — per docs, route them to verify
        // it rather than implying a retry will help (retrying Google sign-in again just 409s again).
        if (err instanceof ApiError && err.status === 409) {
          setError("An account with this email already exists — please verify it first.");
        } else {
          setError("Couldn't sign in with Google. Please try again.");
        }
      }
    },
    onError: () => setError("Couldn't sign in with Google. Please try again."),
  });

  return (
    <div className="space-y-1.5">
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full rounded-xl text-[15px]"
        disabled={googleCallback.isPending}
        onClick={() => login()}
      >
        <GoogleGlyph className="size-4" />
        {label}
      </Button>
      {error && (
        <p className="text-center text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
