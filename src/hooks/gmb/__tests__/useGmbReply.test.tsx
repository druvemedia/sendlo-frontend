import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeReply, makeReview, replyStatus, setAuthenticated } from "@/test/gmb-test-utils";
import { useGmbReview } from "@/hooks/gmb/useGmbReviews";
import {
  useApproveGmbReply,
  useGenerateGmbReply,
  useGmbReplyStatus,
  usePublishGmbReply,
  useRegenerateGmbReply,
  useUpdateGmbReply,
} from "@/hooks/gmb/useGmbReply";
import { GmbActionBlockedError } from "@/lib/gmbReply";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbReplyStatus, GmbReplyWorkflowStatus } from "@/types/gmb";

const R = `${GMB_BASE}/gmb/reviews/rev-1/reply`;
const seen: string[] = [];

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
const seed = (client: QueryClient, s: GmbReplyWorkflowStatus | null) =>
  client.setQueryData(qk.gmbReply("rev-1"), replyStatus(makeReply({ workflow_status: s })));
const reqs = () => seen.filter((x) => !x.startsWith("GET /accounts"));

function trackInvalidations(client: QueryClient) {
  const keys: unknown[] = [];
  const orig = client.invalidateQueries.bind(client);
  client.invalidateQueries = ((...a: Parameters<typeof orig>) => {
    keys.push(a[0]?.queryKey);
    return orig(...a);
  }) as typeof client.invalidateQueries;
  return keys;
}

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("useGmbReplyStatus — lazy", () => {
  it("makes no request until it is mounted for a review, then loads that review's reply only", async () => {
    server.use(http.get(R, () => HttpResponse.json(envelope(replyStatus(makeReply())))));
    expect(seen).toEqual([]);
    const { result } = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data?.status).toBe("ready"));
    expect(seen).toEqual(["GET /reviews/rev-1/reply"]);
  });

  it("'none' (no draft yet) is a successful state with reply: null", async () => {
    server.use(http.get(R, () => HttpResponse.json(envelope(replyStatus(null)))));
    const { result } = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ status: "none", reply: null });
  });

  it("response `status: ready` is separate from workflow_status", async () => {
    server.use(http.get(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "CONFLICT" }))))));
    const { result } = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data?.reply?.workflow_status).toBe("CONFLICT"));
    expect(result.current.data?.status).toBe("ready");
  });

  it("is idle until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    const { result } = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(appLikeClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(seen).toEqual([]);
  });

  it("a 5xx is not retried, and focus does not refetch it repeatedly", async () => {
    let calls = 0;
    server.use(
      http.get(R, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });
});

describe("reply mutations write qk.gmbReply and leave the reviews list alone", () => {
  function setup(from: GmbReplyWorkflowStatus | null) {
    const client = appLikeClient();
    seed(client, from);
    const list = { items: [makeReview()], meta: { page: 1, page_size: 20, total: 1 } };
    client.setQueryData(qk.gmbReviews("loc-1", 1, 20), list);
    return { client, list, invalidated: trackInvalidations(client) };
  }

  it("generate: idempotent — an existing draft comes back as a normal success, not an error", async () => {
    const { client, list, invalidated } = setup("EDITED");
    server.use(http.post(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "EDITED", reply_text: "existing" }))))));
    const { result } = renderHook(() => useGenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(result.current.isError).toBe(false);
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.reply_text).toBe("existing");
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
    expect(invalidated).toEqual([]);
  });

  it("generate works when nothing is cached yet (no draft)", async () => {
    const client = appLikeClient();
    server.use(http.post(R, () => HttpResponse.json(envelope(replyStatus(makeReply())))));
    const { result } = renderHook(() => useGenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.workflow_status).toBe("GENERATED");
  });

  it.each(["GENERATED", "EDITED"] as const)("regenerate is allowed from %s", async (from) => {
    const { client, list, invalidated } = setup(from);
    server.use(
      http.post(`${R}/regenerate`, () => HttpResponse.json(envelope(replyStatus(makeReply({ attempt: 2, reply_text: "second try" }))))),
    );
    const { result } = renderHook(() => useRegenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.attempt).toBe(2);
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
    expect(invalidated).toEqual([]);
  });

  it.each(["APPROVED", "PUBLISHED", "PUBLISH_FAILED", "CONFLICT"] as const)(
    "regenerate is BLOCKED from %s — rejected client-side, no request sent",
    async (from) => {
      const { client } = setup(from);
      const { result } = renderHook(() => useRegenerateGmbReply("rev-1"), { wrapper: wrap(client) });
      let err: unknown;
      await act(async () => {
        err = await result.current.mutateAsync().catch((e) => e);
      });
      expect(err).toBeInstanceOf(GmbActionBlockedError);
      expect((err as ApiError).status).toBe(409);
      expect(reqs()).toEqual([]);
    },
  );

  it("regenerate with nothing cached (state unknown) is blocked too", async () => {
    const { result } = renderHook(() => useRegenerateGmbReply("rev-1"), { wrapper: wrap(appLikeClient()) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect(err).toBeInstanceOf(GmbActionBlockedError);
    expect(reqs()).toEqual([]);
  });

  it("edit: PUT { reply_text } and the returned draft replaces the cached one", async () => {
    const { client, list, invalidated } = setup("GENERATED");
    let body: unknown;
    server.use(
      http.put(R, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "EDITED", reply_text: "My words" }))));
      }),
    );
    const { result } = renderHook(() => useUpdateGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync("My words");
    });
    expect(body).toEqual({ reply_text: "My words" });
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.workflow_status).toBe("EDITED");
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
    expect(invalidated).toEqual([]);
    expect(reqs()).toEqual(["PUT /reviews/rev-1/reply"]); // no follow-up reply fetch
  });

  it.each(["GENERATED", "EDITED", "APPROVED", "PUBLISHED", "PUBLISH_FAILED", "CONFLICT"] as const)(
    "edit is allowed from %s (the sanctioned way out of an approved/terminal state)",
    async (from) => {
      const { client } = setup(from);
      server.use(http.put(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "EDITED" }))))));
      const { result } = renderHook(() => useUpdateGmbReply("rev-1"), { wrapper: wrap(client) });
      await act(async () => {
        await result.current.mutateAsync("x");
      });
      expect(reqs()).toEqual(["PUT /reviews/rev-1/reply"]);
    },
  );

  it.each(["GENERATED", "EDITED"] as const)("approve is allowed from %s: no body, cache updated, list untouched", async (from) => {
    const { client, list, invalidated } = setup(from);
    let raw = "x";
    server.use(
      http.post(`${R}/approve`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "APPROVED", approved_text: "frozen" }))));
      }),
    );
    const { result } = renderHook(() => useApproveGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(raw).toBe("");
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.workflow_status).toBe("APPROVED");
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
    expect(invalidated).toEqual([]);
  });

  it.each(["APPROVED", "PUBLISHED", "PUBLISH_FAILED", "CONFLICT"] as const)("approve is blocked from %s (no request)", async (from) => {
    const { client } = setup(from);
    const { result } = renderHook(() => useApproveGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect(err).toBeInstanceOf(GmbActionBlockedError);
    expect(reqs()).toEqual([]);
  });
});

describe("usePublishGmbReply", () => {
  function setup(from: GmbReplyWorkflowStatus | null) {
    const client = appLikeClient();
    seed(client, from);
    const list = { items: [makeReview()], meta: { page: 1, page_size: 20, total: 1 } };
    client.setQueryData(qk.gmbReviews("loc-1", 1, 20), list);
    return { client, list, invalidated: trackInvalidations(client) };
  }

  it.each(["APPROVED", "PUBLISH_FAILED"] as const)("publishes from %s with NO body and writes PUBLISHED into the reply cache", async (from) => {
    const { client, list, invalidated } = setup(from);
    let raw = "x";
    server.use(
      http.post(`${R}/publish`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "PUBLISHED", published_at: "2026-09-20T10:00:00+00:00" }))));
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview({ google_reply_comment: "converged" })))),
    );
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(raw).toBe("");
    expect((client.getQueryData(qk.gmbReply("rev-1")) as GmbReplyStatus).reply?.workflow_status).toBe("PUBLISHED");
    // Google's reply on the review detail converged; the LIST is untouched.
    expect(invalidated).toEqual([qk.gmbReview("rev-1")]);
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
  });

  it.each(["GENERATED", "EDITED", "PUBLISHED", "CONFLICT"] as const)(
    "publish is BLOCKED from %s — no request sent (no Publish / Retry / force from these states)",
    async (from) => {
      const { client } = setup(from);
      const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
      let err: unknown;
      await act(async () => {
        err = await result.current.mutateAsync().catch((e) => e);
      });
      expect(err).toBeInstanceOf(GmbActionBlockedError);
      expect(reqs()).toEqual([]);
    },
  );

  it("takes no variables: it cannot be handed content to publish (checked by the compiler; never executed)", () => {
    const { client } = setup("APPROVED");
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    // The call below is never run: running it would send a real publish request. The @ts-expect-error
    // is the assertion — if publish's mutate() ever accepted an argument, it would stop being an error.
    const typeOnly = () => {
      // @ts-expect-error — publish's mutate() accepts no arguments
      result.current.mutate({ reply_text: "smuggled" });
    };
    expect(typeof typeOnly).toBe("function");
    expect(reqs()).toEqual([]);
  });

  it("a persisted failure (502): the reply is re-read ONCE to pick up PUBLISH_FAILED + publish_error; never auto-retried", async () => {
    const { client, list } = setup("APPROVED");
    let publishCalls = 0;
    let replyGets = 0;
    server.use(
      http.post(`${R}/publish`, () => {
        publishCalls++;
        return HttpResponse.json(errorEnvelope("Publishing the reply failed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
      }),
      http.get(R, () => {
        replyGets++;
        return HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "PUBLISH_FAILED", publish_error: "Google rejected the reply" }))));
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
    );
    const observer = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(client) });
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(observer.result.current.data?.reply?.workflow_status).toBe("PUBLISH_FAILED"));
    await new Promise((r) => setTimeout(r, 150));
    expect(publishCalls).toBe(1);
    expect(replyGets).toBe(1);
    expect(observer.result.current.data?.reply?.publish_error).toBe("Google rejected the reply");
    expect(client.getQueryData(qk.gmbReviews("loc-1", 1, 20))).toBe(list);
  });

  it("a reply CONFLICT (409 from publish): re-reads reply + review once, no auto-retry", async () => {
    const { client } = setup("APPROVED");
    let publishCalls = 0;
    let reviewGets = 0;
    server.use(
      http.post(`${R}/publish`, () => {
        publishCalls++;
        return HttpResponse.json(errorEnvelope("Google already has a different reply", [{ code: "CONFLICT", message: "x" }]), { status: 409 });
      }),
      http.get(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "CONFLICT" }))))),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => {
        reviewGets++;
        return HttpResponse.json(envelope(makeReview({ google_reply_comment: "Their reply" })));
      }),
    );
    const observer = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(client) });
    const detail = renderHook(() => useGmbReview("rev-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true)); // initial load settled first
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(observer.result.current.data?.reply?.workflow_status).toBe("CONFLICT"));
    await waitFor(() => expect(detail.result.current.data?.google_reply_comment).toBe("Their reply"));
    await new Promise((r) => setTimeout(r, 150));
    expect(publishCalls).toBe(1);
    // one initial load + exactly one post-failure re-read
    expect(reviewGets).toBe(2);
  });

  it("a 429 changes nothing server-side: no re-read, no auto-resend", async () => {
    const { client, invalidated } = setup("APPROVED");
    let publishCalls = 0;
    server.use(
      http.post(`${R}/publish`, () => {
        publishCalls++;
        return HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s.", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 200));
    expect((err as ApiError).status).toBe(429);
    expect(publishCalls).toBe(1);
    expect(invalidated).toEqual([]);
    expect(reqs()).toEqual(["POST /reviews/rev-1/reply/publish"]);
  });

  it("unauthenticated: rejects with a 401 and sends nothing", async () => {
    const { client } = setup("APPROVED");
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    const { result } = renderHook(() => usePublishGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect((err as ApiError).status).toBe(401);
    expect(reqs()).toEqual([]);
  });
});

describe("other failures", () => {
  it("a server 409 on regenerate means our state was stale: the reply is re-read once, the POST never retried", async () => {
    const client = appLikeClient();
    seed(client, "EDITED"); // cache says regenerate is fine; the server disagrees
    let posts = 0;
    let gets = 0;
    server.use(
      http.post(`${R}/regenerate`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("This reply has already been approved or published. Edit it explicitly before requesting a new AI draft.", [{ code: "CONFLICT", message: "x" }]), { status: 409 });
      }),
      http.get(R, () => {
        gets++;
        return HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "APPROVED" }))));
      }),
    );
    const observer = renderHook(() => useGmbReplyStatus("rev-1"), { wrapper: wrap(client) });
    const { result } = renderHook(() => useRegenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await waitFor(() => expect(observer.result.current.data?.reply?.workflow_status).toBe("APPROVED"));
    await new Promise((r) => setTimeout(r, 100));
    expect((err as ApiError).status).toBe(409);
    expect(posts).toBe(1);
    expect(gets).toBe(1);
  });

  it.each([
    [429, "RATE_LIMITED"],
    [500, "INTERNAL"],
  ])("generate: a %i is surfaced and never retried, even if the client asks for mutation retries", async (status, code) => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.post(R, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("nope", [{ code, message: "x" }]), { status });
      }),
    );
    const { result } = renderHook(() => useGenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect((err as ApiError).status).toBe(status);
    expect(calls).toBe(1);
  });

  it("a network failure is status 0 and not retried", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.post(R, () => {
        calls++;
        return HttpResponse.error();
      }),
    );
    const { result } = renderHook(() => useGenerateGmbReply("rev-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect((err as ApiError).status).toBe(0);
    expect(calls).toBe(1);
  });
});
