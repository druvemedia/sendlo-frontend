// Base URLs for the four frontend-facing backend microservices, fronted by one
// nginx gateway at predo.one — see src/config/... comments in .env.local for
// why this must be the "www" host, not the apex (redirect + non-GET methods).
export const AUTH_API_URL =
  process.env.NEXT_PUBLIC_AUTH_API_URL ?? "https://www.predo.one/api/v1";
export const INSTAGRAM_API_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_API_URL ?? "https://www.predo.one/api/v1";
export const AUTOMATION_API_URL =
  process.env.NEXT_PUBLIC_AUTOMATION_API_URL ?? "https://www.predo.one/api/v1";
export const PAYMENT_API_URL =
  process.env.NEXT_PUBLIC_PAYMENT_API_URL ?? "https://www.predo.one/api/v1";

// Razorpay's publishable key id — NOT a secret, safe in frontend bundles (also
// returned on every checkout response). RAZORPAY_KEY_SECRET/
// RAZORPAY_WEBHOOK_SECRET must never appear here or anywhere frontend-reachable.
export const RAZORPAY_KEY_ID = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "";

// Google Sign-In (authorization-code flow). Must be a "Web application" OAuth
// client whose id matches the backend's own GOOGLE_CLIENT_ID.
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const GOOGLE_REDIRECT_PATH = "/google/callback";
export function getGoogleRedirectUri(): string {
  if (process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI) {
    return process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI;
  }
  // Route lives under the (auth) route group, which does not add a URL segment.
  if (typeof window !== "undefined") {
    return `${window.location.origin}${GOOGLE_REDIRECT_PATH}`;
  }
  return GOOGLE_REDIRECT_PATH;
}

// Instagram/Meta OAuth callback — instagram-service builds the authorization_url
// itself; the frontend only needs to know which of its own pages receives Meta's
// redirect (must match instagram-service's META_REDIRECT_URI configuration).
export const INSTAGRAM_OAUTH_CALLBACK_PATH =
  process.env.NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH ?? "/instagram/callback";
