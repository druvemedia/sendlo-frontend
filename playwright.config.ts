import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run build && npx next start --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    // NEXT_PUBLIC_* is inlined at BUILD time, and a developer's .env.local may point it at a real host. E2E must only
    // ever address the non-routable CI host (`.invalid` never resolves), whatever the environment says — the GMB mock
    // records any request that addresses another origin (see e2e/gmbBackendModel.ts EXPECTED_GMB_ORIGIN).
    // GMB-10H-5: a real NEXT_PUBLIC_GOOGLE_CLIENT_ID in a developer's .env.local made GoogleAuthProvider (mounted in
    // the root layout, so present on every route including /gmb) load the real accounts.google.com/gsi/client script
    // — a genuine escaped request the mock correctly flagged, discovered by actually running the suite locally.
    // Blanked here for the exact same reason NEXT_PUBLIC_GMB_API_URL already is.
    // W2: NEXT_PUBLIC_E2E_FLAG_OVERRIDES lets a test turn the notification real-time switch on for its own page
    // (localStorage); every other test runs with it off, as production does. Real builds never set it.
    env: {
      NEXT_PUBLIC_GMB_API_URL: "https://gmb-api.ci.invalid/api/v1",
      NEXT_PUBLIC_GOOGLE_CLIENT_ID: "",
      NEXT_PUBLIC_NOTIFICATIONS_REALTIME_ENABLED: "false",
      NEXT_PUBLIC_E2E_FLAG_OVERRIDES: "1",
    },
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
