"use client";

import { GoogleOAuthProvider } from "@react-oauth/google";
import { env } from "@/config/env";

/** No-op when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't configured — the Google button renders disabled instead. */
export function GoogleAuthProvider({ children }: { children: React.ReactNode }) {
  if (!env.googleClientId) return <>{children}</>;
  return <GoogleOAuthProvider clientId={env.googleClientId}>{children}</GoogleOAuthProvider>;
}
