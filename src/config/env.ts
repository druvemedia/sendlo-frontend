function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/**
 * Option B (per-service base URLs) — matches .env.local, which currently points all four
 * at the same nginx gateway (predo.one). See docs/frontend-handbook/03-environment-setup.md.
 */
export const env = {
  authApiUrl: required("NEXT_PUBLIC_AUTH_API_URL", process.env.NEXT_PUBLIC_AUTH_API_URL),
  instagramApiUrl: required("NEXT_PUBLIC_INSTAGRAM_API_URL", process.env.NEXT_PUBLIC_INSTAGRAM_API_URL),
  automationApiUrl: required("NEXT_PUBLIC_AUTOMATION_API_URL", process.env.NEXT_PUBLIC_AUTOMATION_API_URL),
  paymentApiUrl: required("NEXT_PUBLIC_PAYMENT_API_URL", process.env.NEXT_PUBLIC_PAYMENT_API_URL),

  // Optional — left blank in .env.local. Consumers must degrade gracefully (e.g. render the
  // Google button disabled) rather than throwing, since these aren't required for email/phone auth.
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || undefined,
  googleRedirectUri: process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI || undefined,
  instagramOAuthCallbackPath: process.env.NEXT_PUBLIC_INSTAGRAM_OAUTH_CALLBACK_PATH || "/instagram/callback",
  razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || undefined,
};
