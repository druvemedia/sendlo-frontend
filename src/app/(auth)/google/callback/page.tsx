"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useGoogleCallback } from "@/hooks/auth/useGoogleAuth";
import { getGoogleRedirectUri } from "@/config/env";
import { ApiError } from "@/lib/api/envelope";

// Receives Meta— no, Google's — redirect after the user consents. This route
// resolves to /google/callback (the (auth) route group adds no URL segment),
// which must exactly match NEXT_PUBLIC_GOOGLE_REDIRECT_URI / the Google Cloud
// Console "Authorized redirect URI". Guide §01 §4.
export default function GoogleCallbackPage() {
  return (
    <Suspense>
      <GoogleCallback />
    </Suspense>
  );
}

function GoogleCallback() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mutate, isPending } = useGoogleCallback();
  const [error, setError] = useState<string | null>(null);
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    const code = searchParams.get("code");
    const oauthError = searchParams.get("error");

    if (oauthError) {
      setError("Google sign-in was cancelled.");
      return;
    }
    if (!code) {
      setError("Missing authorization code from Google.");
      return;
    }

    mutate(
      { code, redirect_uri: getGoogleRedirectUri() },
      {
        onSuccess: () => {
          toast.success("Signed in with Google");
          router.replace("/dashboard");
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409) {
            setError(
              "An account with this email already exists but isn't verified yet. Log in with your password and verify your email first."
            );
            return;
          }
          setError("We couldn't complete Google sign-in. Please try again.");
        },
      }
    );
  }, [searchParams, mutate, router]);

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-destructive/10">
          <TriangleAlert className="size-5 text-destructive" strokeWidth={1.75} />
        </div>
        <div>
          <h1 className="font-heading text-lg font-semibold">Sign-in failed</h1>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        </div>
        <Button onClick={() => router.replace("/login")}>Back to login</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">
        {isPending ? "Finishing Google sign-in…" : "Redirecting…"}
      </p>
    </div>
  );
}
