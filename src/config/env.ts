// Base URLs for the three frontend-facing backend microservices. There is no API
// gateway yet, so each service is called at its own host — see the backend
// integration guide, Overview §2.3.
export const AUTH_API_URL =
  process.env.NEXT_PUBLIC_AUTH_API_URL ?? "http://localhost:8015/api/v1";
export const INSTAGRAM_API_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_API_URL ?? "http://localhost:8016/api/v1";
export const AUTOMATION_API_URL =
  process.env.NEXT_PUBLIC_AUTOMATION_API_URL ?? "http://localhost:8017/api/v1";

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
