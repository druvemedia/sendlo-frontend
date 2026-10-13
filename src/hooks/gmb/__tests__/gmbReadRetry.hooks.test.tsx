import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAccount,
  makeAppDefaultsQueryClient,
  makeLocation,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { useAuthStore } from "@/store/authStore";

// Real retry predicates; only the WAITS are shortened so the test is fast. The real delays are
// covered by `lib/__tests__/gmbReadRetry.test.ts`.
vi.mock("@/lib/gmbReadRetry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/gmbReadRetry")>()),
  gmbAccountsRetryDelay: () => 5,
  gmbLocationsRetryDelay: () => 5,
}));

import { useDisconnectGmbAccount, useGmbAccounts } from "@/hooks/gmb/useGmbAccounts";
import { useEnableGmbLocation, useGmbLocations } from "@/hooks/gmb/useGmbLocations";

beforeEach(() => setAuthenticated());

/** The app's REAL query defaults (`retry: 1`), so a missing retry rule in a hook would show up. */
function wrap(client: QueryClient = makeAppDefaultsQueryClient({ retryDelay: 5 })) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const fail = (status: number) => () =>
  HttpResponse.json(errorEnvelope("failed", [{ code: "X", message: "x" }]), { status });

/** Serves `responses` in order (the last one repeats); returns the call counter. */
function sequence(method: "get" | "post", url: string, responses: Array<() => Response>) {
  const counter = { calls: 0 };
  server.use(
    http[method](url, () => {
      const r = responses[Math.min(counter.calls, responses.length - 1)];
      counter.calls++;
      return r();
    }),
  );
  return counter;
}

const settle = () => new Promise((r) => setTimeout(r, 60));

describe("useGmbAccounts — transient-only retry", () => {
  it("a 502 followed by a 200 recovers without an error state", async () => {
    const c = sequence("get", `${GMB_BASE}/gmb/accounts`, [fail(502), () => HttpResponse.json(envelope([makeAccount()]))]);
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
    expect(c.calls).toBe(2);
  });

  it("repeated 502s stop after two retries (three requests) and end in an error the caller can refetch", async () => {
    const c = sequence("get", `${GMB_BASE}/gmb/accounts`, [fail(502), fail(502), fail(502), () => HttpResponse.json(envelope([makeAccount()]))]);
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(3);
    // The manual Retry path: one user-triggered refetch recovers.
    act(() => {
      void result.current.refetch();
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(c.calls).toBe(4);
  });

  it("a network failure (status 0) followed by a 200 recovers", async () => {
    const c = sequence("get", `${GMB_BASE}/gmb/accounts`, [() => HttpResponse.error(), () => HttpResponse.json(envelope([makeAccount()]))]);
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(c.calls).toBe(2);
  });

  it.each([403, 404, 422, 429, 500])("a %s is not retried, even under the app default of retry: 1", async (status) => {
    const c = sequence("get", `${GMB_BASE}/gmb/accounts`, [fail(status)]);
    const { result } = renderHook(() => useGmbAccounts(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(1);
  });

  it("still waits for authentication: no request while the session is not authenticated", async () => {
    useAuthStore.setState({ status: "idle", accessToken: null });
    const c = sequence("get", `${GMB_BASE}/gmb/accounts`, [() => HttpResponse.json(envelope([]))]);
    renderHook(() => useGmbAccounts(), { wrapper: wrap() });
    await settle();
    expect(c.calls).toBe(0);
  });
});

describe("useGmbLocations — one retry, never after a 504", () => {
  const url = `${GMB_BASE}/gmb/accounts/acc-1/locations`;

  it("a 503 followed by a 200: exactly one automatic retry", async () => {
    const c = sequence("get", url, [fail(503), () => HttpResponse.json(envelope([makeLocation()]))]);
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(c.calls).toBe(2);
  });

  it("repeated 502s: one retry only, then an error", async () => {
    const c = sequence("get", url, [fail(502)]);
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(2);
  });

  it("a 504 is not retried automatically", async () => {
    const c = sequence("get", url, [fail(504), () => HttpResponse.json(envelope([makeLocation()]))]);
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(1);
  });

  it("a network failure (status 0): exactly one retry", async () => {
    const c = sequence("get", url, [() => HttpResponse.error()]);
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(2);
  });

  it.each([403, 404, 422, 429, 500])("a %s is not retried", async (status) => {
    const c = sequence("get", url, [fail(status)]);
    const { result } = renderHook(() => useGmbLocations("acc-1"), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await settle();
    expect(c.calls).toBe(1);
  });
});

describe("GMB mutations are never retried automatically", () => {
  it("enable location: a 502 is attempted once", async () => {
    const c = sequence("post", `${GMB_BASE}/gmb/locations/loc-1/enable`, [fail(502)]);
    const { result } = renderHook(() => useEnableGmbLocation("acc-1"), { wrapper: wrap() });
    await act(async () => {
      await result.current.mutateAsync("loc-1").catch(() => undefined);
    });
    await settle();
    expect(result.current.isError).toBe(true);
    expect(c.calls).toBe(1);
  });

  it("disconnect account: a 503 is attempted once", async () => {
    const c = sequence("post", `${GMB_BASE}/gmb/accounts/acc-1/disconnect`, [fail(503)]);
    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap() });
    await act(async () => {
      await result.current.mutateAsync("acc-1").catch(() => undefined);
    });
    await settle();
    expect(c.calls).toBe(1);
  });
});
