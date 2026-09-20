import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeLocation, makeReview, setAuthenticated } from "@/test/gmb-test-utils";
import { useGmbReview, useGmbReviewSync, useGmbReviews } from "@/hooks/gmb/useGmbReviews";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbLocation } from "@/types/gmb";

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

const LIST = (loc = "loc-1") => `${GMB_BASE}/gmb/locations/${loc}/reviews`;
const page = (items: unknown[], p: number, total: number) =>
  HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page: p, page_size: 20, total } });

const seen: string[] = [];
beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}${new URL(request.url).search}`));
});
afterEach(() => server.events.removeAllListeners());

describe("useGmbReviews", () => {
  it("loads a page and returns items + meta (no has_next)", async () => {
    server.use(http.get(LIST(), () => page([makeReview()], 1, 1)));
    const { result } = renderHook(() => useGmbReviews("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data?.items).toEqual([makeReview()]));
    expect(result.current.data?.meta).toEqual({ page: 1, page_size: 20, total: 1 });
    expect(seen).toContain("GET /locations/loc-1/reviews?page=1&page_size=20");
  });

  it("each page is its own cache entry; the previous page stays visible while the next loads", async () => {
    const client = appLikeClient();
    server.use(
      http.get(LIST(), async ({ request }) => {
        const p = Number(new URL(request.url).searchParams.get("page"));
        if (p === 2) await new Promise((r) => setTimeout(r, 80));
        return page([makeReview({ id: `rev-p${p}` })], p, 40);
      }),
    );
    const { result, rerender } = renderHook(({ p }) => useGmbReviews("loc-1", p), { wrapper: wrap(client), initialProps: { p: 1 } });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("rev-p1"));

    rerender({ p: 2 });
    expect(result.current.data?.items[0].id).toBe("rev-p1"); // placeholder while page 2 loads
    expect(result.current.isPlaceholderData).toBe(true);
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("rev-p2"));
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBeDefined();
    expect(client.getQueryData(qk.gmbReviews("loc-1", 2, 20))).toBeDefined();
  });

  it("the previous page is only a placeholder within the SAME location — another location's rows never stand in", async () => {
    const client = appLikeClient();
    server.use(
      http.get(LIST("loc-1"), () => page([makeReview({ id: "rev-a", gmb_location_id: "loc-1" })], 1, 1)),
      http.get(LIST("loc-2"), async () => {
        await new Promise((r) => setTimeout(r, 80));
        return page([makeReview({ id: "rev-b", gmb_location_id: "loc-2" })], 1, 1);
      }),
    );
    const { result, rerender } = renderHook(({ loc }) => useGmbReviews(loc, 1), { wrapper: wrap(client), initialProps: { loc: "loc-1" } });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("rev-a"));

    rerender({ loc: "loc-2" });
    expect(result.current.data).toBeUndefined(); // not loc-1's rows under loc-2
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("rev-b"));
    expect(result.current.data?.items.every((r) => r.gmb_location_id === "loc-2")).toBe(true);
  });

  it("is idle (no request) until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    const { result } = renderHook(() => useGmbReviews("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(seen).toEqual([]);
  });

  it("a 5xx is not retried and window focus does not refetch", async () => {
    let calls = 0;
    server.use(
      http.get(LIST(), () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbReviews("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("never requests reply state — the list is a single GET, no per-review fetches", async () => {
    server.use(http.get(LIST(), () => page([makeReview(), makeReview({ id: "rev-2" }), makeReview({ id: "rev-3" })], 1, 3)));
    const { result } = renderHook(() => useGmbReviews("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(seen.filter((s) => s.includes("/reply"))).toEqual([]);
    expect(seen).toHaveLength(1);
  });
});

describe("useGmbReview", () => {
  it("loads a review into its own cache entry, separate from the list", async () => {
    const client = appLikeClient();
    server.use(http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))));
    const { result } = renderHook(() => useGmbReview("rev-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(result.current.data).toEqual(makeReview()));
    expect(client.getQueryData(qk.gmbReview("rev-1"))).toEqual(makeReview());
    expect(client.getQueryCache().findAll({ queryKey: qk.gmbReviewsAll("loc-1") })).toHaveLength(0);
  });

  it("an expired review 404s, is surfaced as an ApiError, and is NOT retried", async () => {
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Review not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 });
      }),
    );
    const { result } = renderHook(() => useGmbReview("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as ApiError).status).toBe(404);
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("does not persist anything to browser storage", async () => {
    server.use(http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))));
    const { result } = renderHook(() => useGmbReview("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    for (const store of [window.localStorage, window.sessionStorage]) {
      const dump = JSON.stringify(Object.entries(store));
      expect(dump).not.toContain("rev-1");
    }
  });
});

describe("useGmbReviewSync — manual sync, no timers", () => {
  function serveDiscovery(status: () => GmbLocation["review_sync_status"], counter: { calls: number }) {
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
        counter.calls++;
        return HttpResponse.json(envelope([makeLocation({ review_sync_status: status() }), makeLocation({ id: "loc-2", review_sync_status: "OK" })]));
      }),
    );
  }
  function trackInvalidations(client: QueryClient) {
    const keys: unknown[] = [];
    const orig = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
      keys.push(a[0]?.queryKey);
      return orig(...a);
    }) as typeof client.invalidateQueries;
    return keys;
  }

  it("queueing POSTs once, invalidates nothing, and does NOT re-read discovery or start any timer", async () => {
    const client = appLikeClient();
    const counter = { calls: 0 };
    serveDiscovery(() => "PENDING", counter);
    let posts = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => {
        posts++;
        return HttpResponse.json(envelope(null));
      }),
    );
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(counter.calls).toBe(1)); // first load only
    const invalidated = trackInvalidations(client);

    await act(async () => {
      await result.current.queue.mutateAsync();
    });
    await new Promise((r) => setTimeout(r, 300)); // any hidden timer/poll would have fired by now

    expect(posts).toBe(1);
    expect(result.current.awaiting).toBe(true);
    expect(counter.calls).toBe(1);
    expect(invalidated).toEqual([]);
  });

  it("a failed queue (429 / 5xx) is surfaced and never retried, and arms nothing", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: 3, retryDelay: 1 }, mutations: { retry: 3, retryDelay: 1 } } });
    serveDiscovery(() => "OK", { calls: 0 });
    let posts = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.queue.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect((err as ApiError).status).toBe(429);
    expect(posts).toBe(1);
    expect(result.current.awaiting).toBe(false);
  });

  it("check while the status is still PENDING: one discovery re-read, reviews list NOT invalidated, still awaiting", async () => {
    const client = appLikeClient();
    const counter = { calls: 0 };
    serveDiscovery(() => "PENDING", counter);
    server.use(http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => HttpResponse.json(envelope(null))));
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(counter.calls).toBe(1));
    await act(async () => {
      await result.current.queue.mutateAsync();
    });
    const invalidated = trackInvalidations(client);

    await act(async () => {
      await result.current.check();
    });

    expect(counter.calls).toBe(2);
    expect(result.current.lastChecked).toBe("PENDING");
    expect(result.current.awaiting).toBe(true);
    expect(invalidated).toEqual([]);
  });

  it.each(["OK", "PARTIAL", "FAILED"] as const)(
    "check that sees %s after a queued sync stops awaiting and invalidates ONLY this location's reviews list, once",
    async (terminal) => {
      const client = appLikeClient();
      const counter = { calls: 0 };
      let status: GmbLocation["review_sync_status"] = "PENDING";
      serveDiscovery(() => status, counter);
      server.use(
        http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => HttpResponse.json(envelope(null))),
        http.get(LIST("loc-1"), () => page([makeReview()], 1, 1)),
      );
      const otherList = [makeReview({ id: "other" })];
      client.setQueryData(qk.gmbReviews("loc-2", 1, 20), { items: otherList, meta: { page: 1, page_size: 20, total: 1 } });
      const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
      await waitFor(() => expect(counter.calls).toBe(1));
      await act(async () => {
        await result.current.queue.mutateAsync();
      });
      const invalidated = trackInvalidations(client);
      status = terminal;

      await act(async () => {
        await result.current.check();
      });

      expect(result.current.awaiting).toBe(false);
      expect(result.current.lastChecked).toBe(terminal);
      expect(invalidated).toEqual([qk.gmbReviewsAll("loc-1")]);
      expect(counter.calls).toBe(2); // the one explicit re-read; invalidating reviews never re-runs discovery
      expect(client.getQueryState(qk.gmbReviews("loc-2", 1, 20))?.isInvalidated).toBe(false);

      // a second check no longer invalidates (nothing is awaiting any more)
      await act(async () => {
        await result.current.check();
      });
      expect(invalidated).toHaveLength(1);
    },
  );

  it("a terminal status observed WITHOUT a queued sync never invalidates the list", async () => {
    const client = appLikeClient();
    const counter = { calls: 0 };
    serveDiscovery(() => "OK", counter);
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(counter.calls).toBe(1));
    const invalidated = trackInvalidations(client);
    await act(async () => {
      await result.current.check();
    });
    expect(invalidated).toEqual([]);
  });

  it("a rate-limited check surfaces the error, invalidates nothing, and is not auto-resent", async () => {
    const client = appLikeClient();
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(envelope([makeLocation({ review_sync_status: "PENDING" })]))
          : HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
      http.post(`${GMB_BASE}/gmb/locations/loc-1/sync`, () => HttpResponse.json(envelope(null))),
    );
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(calls).toBe(1));
    await act(async () => {
      await result.current.queue.mutateAsync();
    });
    const invalidated = trackInvalidations(client);
    await act(async () => {
      await result.current.check();
    });
    await new Promise((r) => setTimeout(r, 150));
    expect((result.current.checkError as ApiError).status).toBe(429);
    expect(result.current.awaiting).toBe(true);
    expect(invalidated).toEqual([]);
    expect(calls).toBe(2);
  });

  it("ignores a concurrent double click on Check: one discovery call", async () => {
    const client = appLikeClient();
    let calls = 0;
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, async () => {
        calls++;
        if (calls > 1) await new Promise((r) => setTimeout(r, 80));
        return HttpResponse.json(envelope([makeLocation()]));
      }),
    );
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(calls).toBe(1));
    await act(async () => {
      await Promise.all([result.current.check(), result.current.check()]);
    });
    expect(calls).toBe(2);
  });
});
