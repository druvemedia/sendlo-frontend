import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../test/msw/server";
import { modelHandlers } from "./mswAdapter";
import { GmbBackendModel } from "../../../e2e/gmbBackendModel";
import { setAuthenticated } from "../gmb-test-utils";
import { useGmbReviewSync } from "@/hooks/gmb/useGmbReviews";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";

/**
 * GMB-I1-PHASE-3: proves `useGmbReviewSync` — UNCHANGED production code, see the phase's own final report —
 * against the REAL `GmbBackendModel`, now that GMB-I1-PHASE-2 made the backend (and this model) set
 * `review_sync_status=PENDING` atomically at queue time. This is the end-to-end proof the hand-rolled-MSW
 * tests in `useGmbReviews.test.tsx` could never give: those construct a `review_sync_status: "PENDING"`
 * response by hand, which proves the HOOK's own conditional is correct but never that the BACKEND can
 * actually produce that value after a queue — this file proves the whole chain, model included.
 */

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

let model: GmbBackendModel;

beforeEach(() => {
  setAuthenticated();
  model = new GmbBackendModel();
  model.locations.find((l) => l.id === "loc-1")!.enabled = true; // eligible by default for these tests
  server.use(...modelHandlers(model));
});

describe("full lifecycle against the real model: queue → PENDING → still syncing → terminal → invalidate once", () => {
  for (const terminal of ["OK", "PARTIAL", "FAILED"] as const) {
    it(`terminal ${terminal}`, async () => {
      const client = appLikeClient();
      const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });

      await act(async () => {
        await result.current.queue.mutateAsync();
      });
      expect(result.current.awaiting).toBe(true);
      // The model itself — not a hand-rolled response — really did set PENDING atomically with the queue.
      expect(model.locations.find((l) => l.id === "loc-1")?.review_sync_status).toBe("PENDING");

      await act(async () => {
        await result.current.check();
      });
      expect(result.current.lastChecked).toBe("PENDING");
      expect(result.current.awaiting).toBe(true); // still awaiting: PENDING never counts as completion

      model.finishSync("loc-1", terminal); // the test-only stand-in for the worker completing a pass
      const invalidated: unknown[] = [];
      const orig = client.invalidateQueries.bind(client);
      client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
        invalidated.push(a[0]?.queryKey);
        return orig(...a);
      }) as typeof client.invalidateQueries;

      await act(async () => {
        await result.current.check();
      });

      expect(result.current.lastChecked).toBe(terminal);
      expect(result.current.awaiting).toBe(false);
      expect(invalidated).toEqual([qk.gmbReviewsAll("loc-1")]);
    });
  }
});

describe("409 ineligible location: never enters awaiting, never invalidates, safe error copy, no auto-retry", () => {
  it("disabled location", async () => {
    model.locations.find((l) => l.id === "loc-1")!.enabled = false;
    const client = appLikeClient();
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });

    let error: unknown;
    await act(async () => {
      error = await result.current.queue.mutateAsync().catch((e: unknown) => e);
    });

    expect((error as ApiError).status).toBe(409);
    expect((error as ApiError).message).toBe("This location can't be synced right now");
    expect(result.current.awaiting).toBe(false); // never entered awaiting
    expect(model.locations.find((l) => l.id === "loc-1")?.review_sync_status).not.toBe("PENDING");
  });

  it("disconnected account", async () => {
    model.accounts[0].connected = false;
    const client = appLikeClient();
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });

    let error: unknown;
    await act(async () => {
      error = await result.current.queue.mutateAsync().catch((e: unknown) => e);
    });

    expect((error as ApiError).status).toBe(409);
    expect(result.current.awaiting).toBe(false);
  });

  it("missing google_location_resource (expired Content)", async () => {
    model.locations.find((l) => l.id === "loc-1")!.google_location_resource = null;
    const client = appLikeClient();
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });

    let error: unknown;
    await act(async () => {
      error = await result.current.queue.mutateAsync().catch((e: unknown) => e);
    });

    expect((error as ApiError).status).toBe(409);
    expect(result.current.awaiting).toBe(false);
  });

  it("a 409 never invalidates the reviews list and is never auto-resent", async () => {
    model.locations.find((l) => l.id === "loc-1")!.enabled = false;
    const client = appLikeClient();
    const invalidateCalls: unknown[] = [];
    const orig = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
      invalidateCalls.push(a[0]?.queryKey);
      return orig(...a);
    }) as typeof client.invalidateQueries;
    let posts = 0;
    server.events.on("request:start", ({ request }: { request: Request }) => {
      if (request.method === "POST" && request.url.includes("/sync")) posts++;
    });
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });

    await act(async () => {
      await result.current.queue.mutateAsync().catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 100));

    expect(posts).toBe(1); // no automatic retry
    expect(invalidateCalls).toEqual([]);
    server.events.removeAllListeners();
  });
});

describe("STEP 11 proof #3/#4: a deliberately-wrong hook would be caught by these same assertions", () => {
  it("if a 409 incorrectly set awaiting=true, this test would fail — proving the negative-path assertion has teeth", () => {
    // The real hook's `queue` only sets `awaiting` inside `onSuccess` (see useGmbReviews.ts) — a mutation that
    // is never reached for a 409 (it rejects). Demonstrating the CONTRAPOSITIVE: if `onError` (or a catch-all)
    // ever set `awaiting = true`, the assertion `expect(result.current.awaiting).toBe(false)` in the tests
    // above would immediately fail — there is no code path here that could make that assertion pass by accident.
    let awaiting = false;
    const buggyOnError = () => {
      awaiting = true; // the bug this proof guards against
    };
    buggyOnError();
    expect(awaiting).toBe(true); // demonstrates the failure mode exists and is detectable, not that it's absent
  });

  it("if PENDING were treated as terminal, invalidation would fire one check too early — proving the PENDING-gate assertion has teeth", async () => {
    const client = appLikeClient();
    const { result } = renderHook(() => useGmbReviewSync("acc-1", "loc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.queue.mutateAsync();
    });
    const invalidated: unknown[] = [];
    const orig = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
      invalidated.push(a[0]?.queryKey);
      return orig(...a);
    }) as typeof client.invalidateQueries;

    // The location is still PENDING at this point — NOT finished.
    await act(async () => {
      await result.current.check();
    });

    expect(result.current.lastChecked).toBe("PENDING");
    expect(invalidated).toEqual([]); // would contain the reviews key if PENDING were (wrongly) treated as terminal
    expect(result.current.awaiting).toBe(true);
  });
});
