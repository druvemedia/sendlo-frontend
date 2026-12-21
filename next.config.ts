import type { NextConfig } from "next";
import path from "path";

/**
 * FRONTEND-6 release audit: the authenticated console had no security headers at
 * all (unlike the collector's `next.config.ts` + nonce-based CSP middleware).
 * These four are the same static, zero-risk baseline the collector already ships —
 * pure hardening, no behavior change for any existing page. A full nonce-based CSP
 * is deliberately NOT added here in this pass: it would need auditing every
 * inline script/style and third-party embed across the whole authenticated app
 * (Razorpay checkout, Google Sign-In, etc.), which is a separate, higher-risk
 * piece of work, not a safe "final polish" change.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  // The password screens of earlier releases: their links are in old emails and bookmarks.
  async redirects() {
    return [
      ...["/forgot-password", "/reset-password"].map((source) => ({
        source,
        destination: "/recover",
        permanent: false,
      })),
      // Signing in and signing up are one screen. Links to the old sign-up pages are on the landing site, in emails and
      // in open tabs.
      { source: "/register/:step*", destination: "/login", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
