import { describe, it, expect, beforeEach } from "vitest";
import { delay, http, HttpResponse } from "msw";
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

/** The real backend's disconnect answer: `success_response(message=...)` — `data` is null. */
const BODYLESS = () => HttpResponse.json(envelope(null, "Google account disconnected"));

describe("useDisconnectGmbAccount", () => {
  function seed(client: QueryClient) {
    client.setQueryData(qk.gmbAccounts, [makeAccount(), makeAccount({ id: "acc-2", email: "other@business.com" })]);
    client.setQueryData(qk.gmbLocations("acc-1"), [makeLocation()]);
    client.setQueryData(qk.gmbLocations("acc-2"), [makeLocation({ id: "loc-2", gmb_account_id: "acc-2" })]);
  }

  it("a bodyless success (data: null) flags THAT account connected:false from the requested id, drops only its locations, and re-reads the list", async () => {
    const client = makeQueryClient();
    seed(client);
    let listReads = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, BODYLESS),
      // Slow, so the assertions below observe the cache BEFORE the refetch lands — proving the patch itself.
      http.get(`${GMB_BASE}/gmb/accounts`, async () => {
        listReads++;
        await delay(150);
        return HttpResponse.json(
          envelope([makeAccount({ connected: false }), makeAccount({ id: "acc-2", email: "other@business.com" })]),
        );
      }),
    );

    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap(client) });
    let resolved: unknown = "unset";
    await act(async () => {
      resolved = await result.current.mutateAsync("acc-1");
    });

    // No error of any kind: the mutation resolved with no data and never entered an error state.
    expect(resolved).toBeNull();
    expect(result.current.isError).toBe(false);

    const accounts = client.getQueryData(qk.gmbAccounts) as { id: string; connected: boolean; email: string }[];
    expect(accounts.find((a) => a.id === "acc-1")?.connected).toBe(false);
    expect(accounts.find((a) => a.id === "acc-2")?.connected).toBe(true); // nothing else is touched
    expect(accounts.find((a) => a.id === "acc-1")?.email).toBe("owner@business.com"); // other fields survive
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBeUndefined(); // this account's locations are gone…
    expect(client.getQueryData(qk.gmbLocations("acc-2"))).toBeDefined(); // …no unrelated cache clearing

    // The accounts list is invalidated. With no observer mounted the entry is only marked stale (no fetch),
    // which is what makes the next reader re-read; an explicit read here shows it is now stale.
    expect(client.getQueryState(qk.gmbAccounts)?.isInvalidated).toBe(true);
    expect(listReads).toBe(0);
  });

  it("with the accounts list mounted, the list is re-read once after a bodyless success", async () => {
    const client = makeQueryClient();
    let disconnected = false;
    let listReads = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () => {
        disconnected = true;
        return BODYLESS();
      }),
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        listReads++;
        return HttpResponse.json(envelope([makeAccount({ connected: !disconnected })]));
      }),
    );
    const { result } = renderHook(() => ({ list: useGmbAccounts(), disconnect: useDisconnectGmbAccount() }), {
      wrapper: wrap(client),
    });
    await waitFor(() => expect(result.current.list.data?.[0].connected).toBe(true));
    expect(listReads).toBe(1);

    await act(async () => {
      await result.current.disconnect.mutateAsync("acc-1");
    });
    await waitFor(() => expect(listReads).toBe(2));
    await waitFor(() => expect(result.current.list.data?.[0].connected).toBe(false));
    await new Promise((r) => setTimeout(r, 50));
    expect(listReads).toBe(2); // one re-read, not a loop
  });

  it("a backend that unexpectedly returns the account object still works — the body is never read", async () => {
    const client = makeQueryClient();
    seed(client);
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () =>
        // Deliberately inconsistent with the requested id/state: if the hook read it, the cache would show it.
        HttpResponse.json(envelope(makeAccount({ id: "acc-2", email: "from-body@business.com", connected: true }))),
      ),
    );
    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync("acc-1");
    });
    expect(result.current.isError).toBe(false);
    const accounts = client.getQueryData(qk.gmbAccounts) as { id: string; connected: boolean; email: string }[];
    expect(accounts.find((a) => a.id === "acc-1")?.connected).toBe(false);
    expect(accounts.find((a) => a.id === "acc-2")).toMatchObject({ connected: true, email: "other@business.com" });
    expect(accounts.some((a) => a.email === "from-body@business.com")).toBe(false);
  });

  it("a 404 leaves every cache unchanged and does not re-read anything", async () => {
    const client = makeQueryClient();
    seed(client);
    const before = JSON.stringify(client.getQueryData(qk.gmbAccounts));
    let listReads = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/accounts/acc-1/disconnect`, () =>
        HttpResponse.json(errorEnvelope("Google account not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 }),
      ),
      http.get(`${GMB_BASE}/gmb/accounts`, () => {
        listReads++;
        return HttpResponse.json(envelope([]));
      }),
    );
    const { result } = renderHook(() => useDisconnectGmbAccount(), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync("acc-1").catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(JSON.stringify(client.getQueryData(qk.gmbAccounts))).toBe(before);
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBeDefined();
    expect(client.getQueryState(qk.gmbAccounts)?.isInvalidated).toBe(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(listReads).toBe(0);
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
