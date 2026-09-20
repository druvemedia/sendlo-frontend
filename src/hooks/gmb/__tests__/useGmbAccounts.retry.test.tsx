import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, errorEnvelope, setAuthenticated } from "@/test/gmb-test-utils";
import { useGmbAccounts } from "@/hooks/gmb/useGmbAccounts";

beforeEach(() => setAuthenticated());

describe("useGmbAccounts — manual reads only", () => {
  it("a failed load is not retried automatically (even under the app's default of one retry) and focus does not refetch", async () => {
    // The same defaults QueryProvider gives the real app.
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, retryDelay: 1, refetchOnWindowFocus: true } } });
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbAccounts(), {
      wrapper: function Wrapper({ children }: { children: React.ReactNode }) {
        return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
      },
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 120));
    expect(calls).toBe(1);
  });
});
