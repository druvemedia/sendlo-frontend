import { type ReactElement, type ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";

/** review-service base for MSW handlers — matches vitest.config.ts `NEXT_PUBLIC_REVIEW_API_URL`. */
export const REVIEW_BASE = "http://review.test/api/v1";

/** Success envelope matching `sendlo_shared.responses.success_response`. */
export function envelope<T>(data: T, message = "ok") {
  return {
    success: true,
    message,
    data,
    errors: [],
    metadata: { request_id: "req-test", page: null, page_size: null, total: null },
  };
}

/** Error envelope (AppException-style: `errors:[{code,message}]`; 422: `[{field,message,type}]`). */
export function errorEnvelope(
  message: string,
  errors: Array<{ code?: string; field?: string; message: string; type?: string }> = [],
) {
  return { success: false, message, data: null, errors, metadata: null };
}

/**
 * A structurally-valid JWT with `exp` far in the future so
 * `services/refresh.ts#isExpiringSoon` returns false and `apiRequest` never
 * tries to hit `/auth/refresh` in a test.
 */
const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";

/**
 * The review hooks gate their queries on `useAuthStore((s) => s.status) ===
 * "authenticated"`, and `apiRequest` attaches a bearer token. Flip the real
 * zustand store — no module mock needed.
 */
export function setAuthenticated() {
  useAuthStore.setState({
    status: "authenticated",
    accessToken: FAR_FUTURE_JWT,
    refreshToken: "test-refresh",
  });
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // gcTime Infinity: tests manipulate the cache directly (setQueryData) with
      // no active observer — a 0 gcTime would collect the entry immediately.
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

export function renderWithClient(ui: ReactElement, client = makeQueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...render(ui, { wrapper }) };
}
