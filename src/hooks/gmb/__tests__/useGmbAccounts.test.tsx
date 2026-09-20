import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeAccount, makeLocation, makeQueryClient, setAuthenticated } from "@/test/gmb-test-utils";
import { useDisconnectGmbAccount, useGmbAccounts } from "@/hooks/gmb/useGmbAccounts";
import { qk } from "@/lib/queryKeys";
import { useAuthStore } from "@/store/authStore";

function wrap(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => setAuthenticated());

describe("useGmbAccounts", () => {
  it("loads the account list", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))));
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap(makeQueryClient()) });
    await waitFor(() => expect(result.current.data).toEqual([makeAccount()]));
  });

  it("an empty list is a valid empty state, not an error", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([]))));
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap(makeQueryClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it("surfaces a server error", async () => {
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () =>
        HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }),
      ),
    );
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap(makeQueryClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("does not fetch until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        calls++;
        return HttpResponse.json(envelope([]));
      }),
    );
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap(makeQueryClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(calls).toBe(0);
  });
});

describe("useDisconnectGmbAccount", () => {
  it("writes the server's connected:false account into the cache and drops that account's cached locations", async () => {
    const client = makeQueryClient();
    client.setQueryData(qk.gmbAccounts, [makeAccount()]);
    client.setQueryData(qk.gmbLocations("acc-1"), [makeLocation()]);
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () =>
        HttpResponse.json(envelope(makeAccount({ connected: false }))),
      ),
      // The follow-up accounts refetch reflects the same server state.
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount({ connected: false })]))),
    );

    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync("acc-1");
    });

    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBeUndefined();
    await waitFor(() =>
      expect((client.getQueryData(qk.gmbAccounts) as { connected: boolean }[])[0].connected).toBe(false),
    );
  });

  it("is never retried automatically, even if the client's mutation defaults ask for retries", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("bad gateway", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), {
          status: 502,
        });
      }),
    );
    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync("acc-1").catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });
});
