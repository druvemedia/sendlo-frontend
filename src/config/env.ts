function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/**
 * Option B (per-service base URLs) — matches .env.local, which currently points all four
 * at the same local gateway (http://localhost). See docs/frontend-handbook/03-environment-setup.md.
 */
export const env = {
  authApiUrl: required("NEXT_PUBLIC_AUTH_API_URL", process.env.NEXT_PUBLIC_AUTH_API_URL),
  instagramApiUrl: required("NEXT_PUBLIC_INSTAGRAM_API_URL", process.env.NEXT_PUBLIC_INSTAGRAM_API_URL),
  automationApiUrl: required("NEXT_PUBLIC_AUTOMATION_API_URL", process.env.NEXT_PUBLIC_AUTOMATION_API_URL),
  paymentApiUrl: required("NEXT_PUBLIC_PAYMENT_API_URL", process.env.NEXT_PUBLIC_PAYMENT_API_URL),
  analyticsApiUrl: required("NEXT_PUBLIC_ANALYTICS_API_URL", process.env.NEXT_PUBLIC_ANALYTICS_API_URL),
  usageApiUrl: required("NEXT_PUBLIC_USAGE_API_URL", process.env.NEXT_PUBLIC_USAGE_API_URL),
  // notification-service has no direct host port either, like usage-service — always reached through
  // the gateway (`/api/v1/notifications`), even outside a shared-gateway setup.
  notificationApiUrl: required("NEXT_PUBLIC_NOTIFICATION_API_URL", process.env.NEXT_PUBLIC_NOTIFICATION_API_URL),
  // W2: open a WebSocket for instant notification updates (polling stays on either way). Off unless exactly "true";
  // the backend has its own switch (NOTIFICATIONS_REALTIME_ENABLED) and answers 404 while that one is off.
  notificationsRealtimeEnabled: process.env.NEXT_PUBLIC_NOTIFICATIONS_REALTIME_ENABLED === "true",
  // Playwright builds only (playwright.config.ts): lets a test turn the switch above on for its own page through
  // localStorage, so one build covers it on and off. Unset in every real build, where the check is dead code.
  e2eFlagOverrides: process.env.NEXT_PUBLIC_E2E_FLAG_OVERRIDES === "1",

  // review-service (console surface) — reached through the gateway at `/api/v1/review/*` with the
  // same creator JWT as every other domain (see docs/FRONTEND_REVIEW_COLLECTOR_IMPLEMENTATION_PLAN.md
  // §4 / §22.3). The customer collector's public `/api/v1/r/*` API is a SEPARATE app on a different
  // origin (sendlo.one) and is deliberately NOT configured here.
  reviewApiUrl: required("NEXT_PUBLIC_REVIEW_API_URL", process.env.NEXT_PUBLIC_REVIEW_API_URL),

  // gmb-service (Google Business Profile review-reply + Local Post automation) — reached through the
  // gateway at `/api/v1/gmb/*` with the same owner JWT as every other domain. See
  // docs/GMB_FRONTEND_INTEGRATION.md (sendlo-backend repo) for the full contract.
  gmbApiUrl: required("NEXT_PUBLIC_GMB_API_URL", process.env.NEXT_PUBLIC_GMB_API_URL),

  // Optional — left blank in .env.local. Consumers must degrade gracefully (e.g. render the
  // Google button disabled) rather than throwing, since these aren't required for email/phone auth.
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || undefined,
  googleRedirectUri: process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI || undefined,
  instagramOAuthCallbackPath: process.env.NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH || "/instagram/callback",
  razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || undefined,

  // Dev-only escape hatch — lets "Create Auto Reply" render without a real Instagram OAuth
  // connection, by pretending this account id is connected. Only takes effect outside production
  // (see usages) and only when explicitly set, so it can never leak into a real deploy by accident.
  // The automation-service will still 404/422 on submit unless this id matches a real, owned
  // InstagramAccount row seeded on the backend — set it to a seeded test account's real id to test
  // the full create/publish flow, or leave it as any placeholder to just click through the form UI.
  devFakeInstagramAccountId: process.env.NEXT_PUBLIC_DEV_FAKE_IG_ACCOUNT_ID || undefined,
};
