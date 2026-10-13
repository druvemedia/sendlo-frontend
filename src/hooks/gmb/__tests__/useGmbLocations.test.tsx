import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, onlineManager, QueryClient, QueryClientProvider, type QueryObserverOptions } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeLocation, setAuthenticated } from "@/test/gmb-test-utils";
import { useDisableGmbLocation, useEnableGmbLocation, useGmbLocations } from "@/hooks/gmb/useGmbLocations";
import { qk } from "@/lib/queryKeys";
import { gmbLocationsRetryDelay, retryTransientGmbLocationsRead } from "@/lib/gmbReadRetry";

/** The same defaults `QueryProvider` gives the real app: focus-refetch ON and a retry — the
 * discovery hook has to override both, so tests use these rather than a permissive test client. */
function appLikeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, retryDelay: 1, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
}

function wrap(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function countLocationGets() {
  const counter = { calls: 0 };
  server.use(
    http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
      counter.calls++;
      return HttpResponse.json(envelope([makeLocation()]));
    }),
  );
  return counter;
}

beforeEach(() => setAuthenticated());

describe("useGmbLocations — rate-safe live discovery", () => {
  it("loads the discovered locations once", async () => {
    const counter = countLocationGets();
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data).toEqual([makeLocation()]));
    expect(counter.calls).toBe(1);
  });

  it("does NOT refetch on remount when locations are already cached", async () => {
    const client = appLikeClient();
    const counter = countLocationGets();
    const first = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    const second = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(client) });
    expect(second.result.current.data).toEqual([makeLocation()]);
    await new Promise((r) => setTimeout(r, 50));
    expect(counter.calls).toBe(1);
  });

  it("does NOT refetch on window focus (or reconnect)", async () => {
    const client = appLikeClient();
    const counter = countLocationGets();
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(counter.calls).toBe(1);
  });

  it("has no refetchInterval, never goes stale, and retries only through the transient-read policy", async () => {
    const client = appLikeClient();
    countLocationGets();
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const options = client.getQueryCache().find({ queryKey: qk.gmbLocations("acc-1") })!.options as QueryObserverOptions;
    expect(options.refetchInterval).toBe(false);
    expect(options.refetchOnMount).toBe(false);
    expect(options.refetchOnWindowFocus).toBe(false);
    // GMB-RECOVERY-1: not `false` any more — the named transient-only policy (one retry on network/502/503,
    // never on a 504 or anything else; behaviour covered by gmbReadRetry.hooks.test.tsx).
    expect(options.retry).toBe(retryTransientGmbLocationsRead);
    expect(options.retryDelay).toBe(gmbLocationsRetryDelay);
    expect(options.staleTime).toBe(Infinity);
  });

  it("an explicit refetch (the Refresh action) is the only thing that re-runs discovery", async () => {
    const counter = countLocationGets();
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await act(async () => {
      await result.current.refetch();
    });
    expect(counter.calls).toBe(2);
  });

  it("a failed discovery (e.g. 429) is not retried automatically", async () => {
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), {
          status: 429,
        });
      }),
    );
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("stays idle when disabled (e.g. a disconnected account)", async () => {
    const counter = countLocationGets();
    const { result } = renderHook(() => useGmbLocations("acc-1", { enabled: false }), {
      wrapper: wrap(appLikeClient()),
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(counter.calls).toBe(0);
  });
});

describe("enable / disable location", () => {
  it("writes the server's returned location into the cached list WITHOUT refetching discovery", async () => {
    const client = appLikeClient();
    const counter = countLocationGets();
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/enable`, () =>
        HttpResponse.json(envelope(makeLocation({ enabled: true, profile_sync_status: "OK", phone_number: "+1-555-0100" }))),
      ),
    );
    const list = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(list.result.current.data?.[0].enabled).toBe(false));
    const enable = renderHook(() => useEnableGmbLocation("acc-1"), { wrapper: wrap(client) });

    await act(async () => {
      await enable.result.current.mutateAsync("loc-1");
    });

    await waitFor(() => expect(list.result.current.data?.[0].enabled).toBe(true));
    expect(list.result.current.data?.[0].phone_number).toBe("+1-555-0100");
    expect(counter.calls).toBe(1);
  });

  it("disable patches the cached list the same way", async () => {
    const client = appLikeClient();
    client.setQueryData(qk.gmbLocations("acc-1"), [makeLocation({ enabled: true })]);
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/disable`, () =>
        HttpResponse.json(envelope(makeLocation({ enabled: false }))),
      ),
    );
    const disable = renderHook(() => useDisableGmbLocation("acc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await disable.result.current.mutateAsync("loc-1");
    });
    expect((client.getQueryData(qk.gmbLocations("acc-1")) as { enabled: boolean }[])[0].enabled).toBe(false);
  });

  it("enable/disable are never retried automatically, even if the client asks for mutation retries", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/enable`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("bad gateway", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), {
          status: 502,
        });
      }),
    );
    const enable = renderHook(() => useEnableGmbLocation("acc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await enable.result.current.mutateAsync("loc-1").catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
  });
});
