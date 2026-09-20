import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeAutomation,
  makeContext,
  makeLocation,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { useGmbContext, useSaveGmbContext } from "@/hooks/gmb/useGmbContext";
import { useGmbAutomation, useSaveGmbAutomation } from "@/hooks/gmb/useGmbAutomation";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";

/** The app's real defaults (QueryProvider): focus refetch ON, one query retry — the hooks must override. */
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

const CONTEXT_URL = `${GMB_BASE}/gmb/locations/loc-1/context`;
const AUTOMATION_URL = `${GMB_BASE}/gmb/locations/loc-1/automation`;

beforeEach(() => setAuthenticated());

describe("useGmbContext", () => {
  it("loads the saved context", async () => {
    server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext()))));
    const { result } = renderHook(() => useGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data).toEqual(makeContext()));
  });

  it("data: null is a successful empty state, not an error", async () => {
    server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(null))));
    const { result } = renderHook(() => useGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it("is idle (no request) until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    let calls = 0;
    server.use(
      http.get(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.json(envelope(null));
      }),
    );
    const { result } = renderHook(() => useGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(calls).toBe(0);
  });

  it("surfaces a 404 as an ApiError and does not retry it", async () => {
    let calls = 0;
    server.use(
      http.get(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Location not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 });
      }),
    );
    const { result } = renderHook(() => useGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as ApiError).status).toBe(404);
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("a 5xx is not retried automatically, and window focus does not refetch", async () => {
    let calls = 0;
    server.use(
      http.get(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });
});

describe("useSaveGmbContext — cache isolation", () => {
  it("writes the server response into the context cache ONLY: no invalidation, no automation/discovery traffic", async () => {
    const client = appLikeClient();
    const automation = makeAutomation();
    const locations = [makeLocation()];
    client.setQueryData(qk.gmbContext("loc-1"), makeContext());
    client.setQueryData(qk.gmbAutomation("loc-1"), automation);
    client.setQueryData(qk.gmbLocations("acc-1"), locations);
    const invalidated: unknown[] = [];
    const origInvalidate = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...args: Parameters<typeof origInvalidate>) => {
      invalidated.push(args[0]);
      return origInvalidate(...args);
    }) as typeof client.invalidateQueries;

    const other: string[] = [];
    server.events.on("request:start", ({ request }) => other.push(`${request.method} ${new URL(request.url).pathname}`));
    server.use(
      http.put(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext({ business_name: "Saved Name" })))),
    );

    const { result } = renderHook(() => useSaveGmbContext("loc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ business_name: "Saved Name" });
    });
    server.events.removeAllListeners();

    expect((client.getQueryData(qk.gmbContext("loc-1")) as { business_name: string }).business_name).toBe("Saved Name");
    expect(client.getQueryData(qk.gmbAutomation("loc-1"))).toBe(automation); // same reference: untouched
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBe(locations);
    expect(invalidated).toEqual([]);
    expect(other).toEqual(["PUT /api/v1/gmb/locations/loc-1/context"]);
  });

  it("sends the input as given (partial), and can create the context when none existed", async () => {
    const client = appLikeClient();
    client.setQueryData(qk.gmbContext("loc-1"), null);
    let raw = "";
    server.use(
      http.put(CONTEXT_URL, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makeContext({ sign_off: "Cheers" })));
      }),
    );
    const { result } = renderHook(() => useSaveGmbContext("loc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ sign_off: "Cheers" });
    });
    expect(raw).toBe('{"sign_off":"Cheers"}');
    expect((client.getQueryData(qk.gmbContext("loc-1")) as { sign_off: string }).sign_off).toBe("Cheers");
  });

  it.each([
    [404, "NOT_FOUND"],
    [429, "RATE_LIMITED"],
    [500, "INTERNAL"],
    [502, "EXTERNAL_SERVICE_ERROR"],
  ])("a %i is surfaced and never retried, even if the client asks for mutation retries", async (status, code) => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.put(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("nope", [{ code, message: "x" }]), { status });
      }),
    );
    const { result } = renderHook(() => useSaveGmbContext("loc-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync({ category: "x" }).catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect((err as ApiError).status).toBe(status);
    expect(calls).toBe(1);
  });

  it("a network failure surfaces as status 0 and is not retried", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.put(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.error();
      }),
    );
    const { result } = renderHook(() => useSaveGmbContext("loc-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync({ category: "x" }).catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect((err as ApiError).status).toBe(0);
    expect(calls).toBe(1);
  });

  it("unauthenticated: rejects with a 401 without sending any request (same as the other GMB mutations)", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    let calls = 0;
    server.use(
      http.put(CONTEXT_URL, () => {
        calls++;
        return HttpResponse.json(envelope(makeContext()));
      }),
    );
    const { result } = renderHook(() => useSaveGmbContext("loc-1"), { wrapper: wrap(appLikeClient()) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync({ category: "x" }).catch((e) => e);
    });
    expect((err as ApiError).status).toBe(401);
    expect(calls).toBe(0);
  });
});

describe("useGmbAutomation", () => {
  it("loads the settings", async () => {
    server.use(http.get(AUTOMATION_URL, () => HttpResponse.json(envelope(makeAutomation()))));
    const { result } = renderHook(() => useGmbAutomation("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data).toEqual(makeAutomation()));
  });

  it("is idle (no request) until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    let calls = 0;
    server.use(
      http.get(AUTOMATION_URL, () => {
        calls++;
        return HttpResponse.json(envelope(makeAutomation()));
      }),
    );
    const { result } = renderHook(() => useGmbAutomation("loc-1"), { wrapper: wrap(appLikeClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(calls).toBe(0);
  });

  it("a 5xx is not retried automatically", async () => {
    let calls = 0;
    server.use(
      http.get(AUTOMATION_URL, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbAutomation("loc-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });
});

describe("useSaveGmbAutomation — cache isolation", () => {
  it("writes the server response into the automation cache ONLY", async () => {
    const client = appLikeClient();
    const context = makeContext();
    const locations = [makeLocation()];
    client.setQueryData(qk.gmbAutomation("loc-1"), makeAutomation());
    client.setQueryData(qk.gmbContext("loc-1"), context);
    client.setQueryData(qk.gmbLocations("acc-1"), locations);
    const invalidated: unknown[] = [];
    const origInvalidate = client.invalidateQueries.bind(client);
    client.invalidateQueries = ((...args: Parameters<typeof origInvalidate>) => {
      invalidated.push(args[0]);
      return origInvalidate(...args);
    }) as typeof client.invalidateQueries;

    const other: string[] = [];
    server.events.on("request:start", ({ request }) => other.push(`${request.method} ${new URL(request.url).pathname}`));
    const saved = makeAutomation({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 5 });
    let raw = "";
    server.use(
      http.put(AUTOMATION_URL, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(saved));
      }),
    );

    const { result } = renderHook(() => useSaveGmbAutomation("loc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({
        status: "AUTOMATION_ENABLED",
        auto_reply_min_rating: 1,
        auto_reply_max_rating: 5,
      });
    });
    server.events.removeAllListeners();

    expect(JSON.parse(raw)).toEqual({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 5 });
    expect(client.getQueryData(qk.gmbAutomation("loc-1"))).toEqual(saved);
    expect(client.getQueryData(qk.gmbContext("loc-1"))).toBe(context);
    expect(client.getQueryData(qk.gmbLocations("acc-1"))).toBe(locations);
    expect(invalidated).toEqual([]);
    expect(other).toEqual(["PUT /api/v1/gmb/locations/loc-1/automation"]);
  });

  it("an incomplete payload is refused before any request (a bare {} would reset to defaults)", async () => {
    let calls = 0;
    server.use(
      http.put(AUTOMATION_URL, () => {
        calls++;
        return HttpResponse.json(envelope(makeAutomation()));
      }),
    );
    const { result } = renderHook(() => useSaveGmbAutomation("loc-1"), { wrapper: wrap(appLikeClient()) });
    await act(async () => {
      await result.current.mutateAsync({} as never).catch(() => undefined);
    });
    expect(calls).toBe(0);
  });

  it.each([
    [404, "NOT_FOUND"],
    [429, "RATE_LIMITED"],
    [500, "INTERNAL"],
  ])("a %i is surfaced and never retried", async (status, code) => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.put(AUTOMATION_URL, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("nope", [{ code, message: "x" }]), { status });
      }),
    );
    const { result } = renderHook(() => useSaveGmbAutomation("loc-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current
        .mutateAsync({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 2 })
        .catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 50));
    expect((err as ApiError).status).toBe(status);
    expect(calls).toBe(1);
  });

  it("unauthenticated: rejects with a 401 and sends nothing", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    let calls = 0;
    server.use(
      http.put(AUTOMATION_URL, () => {
        calls++;
        return HttpResponse.json(envelope(makeAutomation()));
      }),
    );
    const { result } = renderHook(() => useSaveGmbAutomation("loc-1"), { wrapper: wrap(appLikeClient()) });
    let err: unknown;
    await act(async () => {
      err = await result.current
        .mutateAsync({ status: "AUTOMATION_ENABLED", auto_reply_min_rating: 1, auto_reply_max_rating: 2 })
        .catch((e) => e);
    });
    expect((err as ApiError).status).toBe(401);
    expect(calls).toBe(0);
  });
});
