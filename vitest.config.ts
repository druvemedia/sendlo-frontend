import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * src/config/env.ts throws at import time for any missing NEXT_PUBLIC_* service
 * URL (`required()`). Component/api tests import it transitively, so every
 * required var is given a harmless local value here — mirrors .env.example.
 * NEXT_PUBLIC_REVIEW_API_URL is the FRONTEND-1 addition.
 */
const TEST_ENV = {
  NEXT_PUBLIC_AUTH_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_INSTAGRAM_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_AUTOMATION_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_PAYMENT_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_ANALYTICS_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_USAGE_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_NOTIFICATION_API_URL: "http://localhost/api/v1",
  NEXT_PUBLIC_REVIEW_API_URL: "http://review.test/api/v1",
  NEXT_PUBLIC_GMB_API_URL: "http://gmb.test/api/v1",
};

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**", ".next/**"],
    env: TEST_ENV,
  },
});
