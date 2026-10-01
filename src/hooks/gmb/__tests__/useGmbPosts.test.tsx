import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeAppDefaultsQueryClient, makePost, setAuthenticated } from "@/test/gmb-test-utils";
import {
  GMB_POST_IMAGE_POLL_MS,
  pageImagePollInterval,
  postImagePollInterval,
  useApproveGmbPost,
  useGenerateGmbPost,
  useGmbPost,
  useGmbPosts,
  usePublishGmbPost,
  useUpdateGmbPost,
} from "@/hooks/gmb/useGmbPosts";
import { GmbActionBlockedError } from "@/lib/gmbReply";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import type { GmbPagedResult, GmbPost, GmbPostWorkflowStatus } from "@/types/gmb";

const seen: string[] = [];
const P = (id = "post-1") => `${GMB_BASE}/gmb/posts/${id}`;
const LIST = `${GMB_BASE}/gmb/locations/loc-1/posts`;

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
const page = (items: unknown[], p: number, total: number) =>
  HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page: p, page_size: 20, total } });
const reqs = () => seen.filter((s) => s.startsWith("POST") || s.startsWith("PUT"));

const FULL = { title: "T", body: "Body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null } as const;

function seedCaches(client: QueryClient, status: GmbPostWorkflowStatus | null, type: GmbPost["post_type"] = "UPDATE") {
  const post = makePost({ workflow_status: status, post_type: type });
  const other = makePost({ id: "post-2", title: "Other" });
  client.setQueryData(qk.gmbPost("post-1"), post);
  const list: GmbPagedResult<GmbPost> = { items: [post, other], meta: { page: 1, page_size: 20, total: 2 } };
  client.setQueryData(qk.gmbPosts("loc-1", 1, 20), list);
  return { post, other };
}
const listRow = (client: QueryClient, id: string) =>
  (client.getQueryData(qk.gmbPosts("loc-1", 1, 20)) as GmbPagedResult<GmbPost>).items.find((p) => p.id === id)!;

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("useGmbPosts — location isolation", () => {
  it("the previous page is only a placeholder within the SAME location — another location's posts never stand in", async () => {
    const client = appLikeClient();
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, () => page([makePost({ id: "post-a", gmb_location_id: "loc-1" })], 1, 1)),
      http.get(`${GMB_BASE}/gmb/locations/loc-2/posts`, async () => {
        await new Promise((r) => setTimeout(r, 80));
        return page([makePost({ id: "post-b", gmb_location_id: "loc-2" })], 1, 1);
      }),
    );
    const { result, rerender } = renderHook(({ loc }) => useGmbPosts(loc, 1), { wrapper: wrap(client), initialProps: { loc: "loc-1" } });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("post-a"));

    rerender({ loc: "loc-2" });
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("post-b"));
  });
});

describe("useGmbPosts", () => {
  it("loads a page: items + meta; each row already has its workflow state, and NO per-row detail request is made (no N+1)", async () => {
    server.use(http.get(LIST, () => page([makePost({ workflow_status: "APPROVED" }), makePost({ id: "post-2", workflow_status: "PUBLISH_UNKNOWN" }), makePost({ id: "post-3" })], 1, 3)));
    const { result } = renderHook(() => useGmbPosts("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(3));
    expect(result.current.data?.items.map((p) => p.workflow_status)).toEqual(["APPROVED", "PUBLISH_UNKNOWN", "GENERATED"]);
    expect(result.current.data?.meta).toEqual({ page: 1, page_size: 20, total: 3 });
    await new Promise((r) => setTimeout(r, 80));
    expect(seen).toEqual(["GET /locations/loc-1/posts"]);
  });

  it("pages are separate cache entries; the previous page stays visible while the next loads", async () => {
    const client = appLikeClient();
    server.use(
      http.get(LIST, async ({ request }) => {
        const p = Number(new URL(request.url).searchParams.get("page"));
        if (p === 2) await new Promise((r) => setTimeout(r, 80));
        return page([makePost({ id: `post-p${p}` })], p, 40);
      }),
    );
    const { result, rerender } = renderHook(({ p }) => useGmbPosts("loc-1", p), { wrapper: wrap(client), initialProps: { p: 1 } });
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("post-p1"));
    rerender({ p: 2 });
    expect(result.current.data?.items[0].id).toBe("post-p1");
    expect(result.current.isPlaceholderData).toBe(true);
    await waitFor(() => expect(result.current.data?.items[0].id).toBe("post-p2"));
    expect(client.getQueryData(qk.gmbPosts("loc-1", 1, 20))).toBeDefined();
    expect(client.getQueryData(qk.gmbPosts("loc-1", 2, 20))).toBeDefined();
  });

  it("uses the location-specific key: another location's cache is a different entry", async () => {
    const client = appLikeClient();
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/:id/posts`, ({ params }) => page([makePost({ id: `p-${params.id}`, gmb_location_id: String(params.id) })], 1, 1)),
    );
    const a = renderHook(() => useGmbPosts("loc-a", 1), { wrapper: wrap(client) });
    const b = renderHook(() => useGmbPosts("loc-b", 1), { wrapper: wrap(client) });
    await waitFor(() => expect(a.result.current.data?.items[0].id).toBe("p-loc-a"));
    await waitFor(() => expect(b.result.current.data?.items[0].id).toBe("p-loc-b"));
    expect(client.getQueryData(qk.gmbPosts("loc-a", 1, 20))).not.toBe(client.getQueryData(qk.gmbPosts("loc-b", 1, 20)));
  });

  it("is idle until authenticated", async () => {
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    const { result } = renderHook(() => useGmbPosts("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.fetchStatus).toBe("idle");
    expect(seen).toEqual([]);
  });

  it("a 5xx is not retried and window focus does not refetch", async () => {
    let calls = 0;
    server.use(
      http.get(LIST, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => useGmbPosts("loc-1", 1), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });
});

describe("useGmbPost", () => {
  it("loads into its own cache entry", async () => {
    const client = appLikeClient();
    server.use(http.get(P(), () => HttpResponse.json(envelope(makePost()))));
    const { result } = renderHook(() => useGmbPost("post-1"), { wrapper: wrap(client) });
    await waitFor(() => expect(result.current.data).toEqual(makePost()));
    expect(client.getQueryData(qk.gmbPost("post-1"))).toEqual(makePost());
  });

  it("a missing post 404s, surfaces as an ApiError, and is not retried", async () => {
    let calls = 0;
    server.use(
      http.get(P(), () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Post not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 });
      }),
    );
    const { result } = renderHook(() => useGmbPost("post-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as ApiError).status).toBe(404);
    await new Promise((r) => setTimeout(r, 100));
    expect(calls).toBe(1);
  });

  it("nothing is written to browser storage", async () => {
    server.use(http.get(P(), () => HttpResponse.json(envelope(makePost()))));
    const { result } = renderHook(() => useGmbPost("post-1"), { wrapper: wrap(appLikeClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });
});

describe("useGenerateGmbPost", () => {
  it("caches the new post's detail (so opening it needs no GET) and re-reads THIS location's list once", async () => {
    const client = appLikeClient();
    const otherList: GmbPagedResult<GmbPost> = { items: [], meta: { page: 1, page_size: 20, total: 0 } };
    client.setQueryData(qk.gmbPosts("loc-2", 1, 20), otherList);
    let raw = "";
    server.use(
      http.post(`${LIST}/generate`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makePost({ id: "post-new" })));
      }),
    );
    const { result } = renderHook(() => useGenerateGmbPost("loc-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ post_type: "UPDATE", topic: "Autumn" });
    });
    expect(JSON.parse(raw)).toEqual({ post_type: "UPDATE", topic: "Autumn" });
    expect((client.getQueryData(qk.gmbPost("post-new")) as GmbPost).id).toBe("post-new");
    expect(client.getQueryData(qk.gmbPosts("loc-2", 1, 20))).toBe(otherList);
    expect(client.getQueryState(qk.gmbPosts("loc-2", 1, 20))?.isInvalidated).toBe(false);
  });

  it.each([[422], [429], [500]])("a %i is surfaced and never retried", async (status) => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    let calls = 0;
    server.use(
      http.post(`${LIST}/generate`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("nope", [{ code: "X", message: "x" }]), { status });
      }),
    );
    const { result } = renderHook(() => useGenerateGmbPost("loc-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync({ post_type: "UPDATE" }).catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 80));
    expect((err as ApiError).status).toBe(status);
    expect(calls).toBe(1);
  });
});

describe("useUpdateGmbPost — full replacement", () => {
  it("sends the complete payload and patches the individual cache AND the matching list row — with no list GET", async () => {
    const client = appLikeClient();
    seedCaches(client, "GENERATED");
    let raw = "";
    server.use(
      http.put(P(), async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makePost({ workflow_status: "EDITED", edited_title: "T", edited_body: FULL.body })));
      }),
    );
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ ...FULL });
    });
    expect(JSON.parse(raw)).toEqual(FULL);
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("EDITED");
    expect(listRow(client, "post-1").workflow_status).toBe("EDITED");
    expect(listRow(client, "post-2").title).toBe("Other"); // other rows untouched
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
  });

  it("the input type is the COMPLETE payload — a partial patch is a compile error", () => {
    const client = appLikeClient();
    seedCaches(client, "GENERATED");
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(client) });
    // @ts-expect-error — updatePost requires every editable field (no Partial<>)
    void result.current.mutateAsync({ body: "only the body" }).catch(() => undefined);
  });

  it("an incomplete payload smuggled past the types is refused before any request", async () => {
    const client = appLikeClient();
    seedCaches(client, "GENERATED");
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ body: "only the body" } as never).catch(() => undefined);
    });
    expect(reqs()).toEqual([]);
  });

  it.each(["GENERATED", "EDITED", "APPROVED", "PUBLISHED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const)("edit is allowed from %s", async (from) => {
    const client = appLikeClient();
    seedCaches(client, from);
    server.use(http.put(P(), () => HttpResponse.json(envelope(makePost({ workflow_status: "EDITED" })))));
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync({ ...FULL });
    });
    expect(reqs()).toEqual(["PUT /posts/post-1"]);
  });

  it("with nothing cached (state unknown) the edit is blocked without a request", async () => {
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(appLikeClient()) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync({ ...FULL }).catch((e) => e);
    });
    expect(err).toBeInstanceOf(GmbActionBlockedError);
    expect(reqs()).toEqual([]);
  });

  it("a 422 (both shapes) is surfaced as-is and never retried", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 } } });
    client.setQueryData(qk.gmbPost("post-1"), makePost());
    let n = 0;
    server.use(
      http.put(P(), () => {
        n++;
        return n === 1
          ? HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.cta_url", message: "bad", type: "x" }]), { status: 422 })
          : HttpResponse.json(errorEnvelope("Invalid", [{ code: "VALIDATION_ERROR", message: "url_required_for_action_type" }]), { status: 422 });
      }),
    );
    const { result } = renderHook(() => useUpdateGmbPost("post-1"), { wrapper: wrap(client) });
    const errs: ApiError[] = [];
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        errs.push((await result.current.mutateAsync({ ...FULL }).catch((e) => e)) as ApiError);
      });
    }
    expect(errs[0].errors[0].field).toBe("body.cta_url");
    expect(errs[1].errors[0].code).toBe("VALIDATION_ERROR");
    expect(n).toBe(2); // one request per explicit call, nothing more
  });
});

describe("useApproveGmbPost", () => {
  it.each(["GENERATED", "EDITED"] as const)("approves from %s with NO body and patches the post + its list row (no list GET)", async (from) => {
    const client = appLikeClient();
    seedCaches(client, from);
    let raw = "x";
    server.use(
      http.post(`${P()}/approve`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makePost({ workflow_status: "APPROVED", approved_body: "frozen" })));
      }),
    );
    const { result } = renderHook(() => useApproveGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(raw).toBe("");
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("APPROVED");
    expect(listRow(client, "post-1").workflow_status).toBe("APPROVED");
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
  });

  it.each(["APPROVED", "PUBLISHED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const)("approve is blocked from %s (no request)", async (from) => {
    const client = appLikeClient();
    seedCaches(client, from);
    const { result } = renderHook(() => useApproveGmbPost("post-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect(err).toBeInstanceOf(GmbActionBlockedError);
    expect(reqs()).toEqual([]);
  });
});

describe("usePublishGmbPost", () => {
  it.each(["APPROVED", "PUBLISH_FAILED"] as const)("publishes an UPDATE from %s with NO body; patches the post + its list row; no list GET", async (from) => {
    const client = appLikeClient();
    seedCaches(client, from);
    let raw = "x";
    server.use(
      http.post(`${P()}/publish`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISHED", published_at: "2026-09-20T10:00:00+00:00" })));
      }),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(raw).toBe("");
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("PUBLISHED");
    expect(listRow(client, "post-1").workflow_status).toBe("PUBLISHED");
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
  });

  it.each(["GENERATED", "EDITED", "PUBLISHED", "PUBLISH_UNKNOWN"] as const)("publish is BLOCKED from %s — no request (least of all from PUBLISH_UNKNOWN)", async (from) => {
    const client = appLikeClient();
    seedCaches(client, from);
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect(err).toBeInstanceOf(GmbActionBlockedError);
    expect(reqs()).toEqual([]);
  });

  it.each(["OFFER", "EVENT"] as const)("publish is BLOCKED for %s posts in every state — no request", async (type) => {
    for (const from of ["APPROVED", "PUBLISH_FAILED"] as const) {
      const client = appLikeClient();
      seedCaches(client, from, type);
      const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
      let err: unknown;
      await act(async () => {
        err = await result.current.mutateAsync().catch((e) => e);
      });
      expect(err).toBeInstanceOf(GmbActionBlockedError);
      expect((err as ApiError).message).toMatch(/offer and event/i);
    }
    expect(reqs()).toEqual([]);
  });

  it("takes no variables: it cannot be handed content (checked by the compiler; never executed)", () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED");
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    const typeOnly = () => {
      // @ts-expect-error — publish's mutate() accepts no arguments
      result.current.mutate({ body: "smuggled" });
    };
    expect(typeof typeOnly).toBe("function");
    expect(reqs()).toEqual([]);
  });

  it("a definitive failure (502): the post is re-read ONCE → PUBLISH_FAILED + publish_error, written to the post AND its list row; never auto-retried", async () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED");
    let publishes = 0;
    let gets = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.json(errorEnvelope("Publishing the post failed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
      }),
      http.get(P(), () => {
        gets++;
        return HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_FAILED", publish_error: "Google rejected the post" })));
      }),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 150));
    expect(publishes).toBe(1);
    expect(gets).toBe(1);
    const post = client.getQueryData(qk.gmbPost("post-1")) as GmbPost;
    expect(post.workflow_status).toBe("PUBLISH_FAILED");
    expect(post.publish_error).toBe("Google rejected the post");
    expect(listRow(client, "post-1").workflow_status).toBe("PUBLISH_FAILED");
  });

  it("a FAILED re-read performs exactly ONE GET under the app's real query defaults (retry: 1) — the re-read is never retried", async () => {
    // A 1ms back-off (the real one is 1s) so that a stray automatic retry would show up inside the wait below.
    const client = makeAppDefaultsQueryClient({ retryDelay: 1 });
    seedCaches(client, "APPROVED");
    let publishes = 0;
    let gets = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.json(errorEnvelope("Publishing the post failed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
      }),
      http.get(P(), () => {
        gets++;
        return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      }),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 200));
    expect(publishes).toBe(1);
    expect(gets).toBe(1);
    // The failed re-read changes nothing: the state the user already had stays cached.
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("APPROVED");
  });

  it("an ambiguous failure (502 → PUBLISH_UNKNOWN): re-read once, state observed, and nothing is retried or reconciled", async () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED");
    let publishes = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.json(errorEnvelope("Publish outcome could not be confirmed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
      }),
      http.get(P(), () => HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_UNKNOWN" })))),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 200));
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("PUBLISH_UNKNOWN");
    expect(listRow(client, "post-1").workflow_status).toBe("PUBLISH_UNKNOWN");
    expect(publishes).toBe(1);
    expect(seen.filter((s) => s.startsWith("PUT") || s.includes("/approve"))).toEqual([]); // no silent edit/approve
  });

  it("a 409 from the server is a workflow message + one re-read, not a generic retry", async () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED"); // stale cache: the server already moved to PUBLISH_UNKNOWN
    let publishes = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.json(errorEnvelope("This post's previous publish outcome could not be confirmed and requires manual verification", [{ code: "CONFLICT", message: "x" }]), { status: 409 });
      }),
      http.get(P(), () => HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_UNKNOWN" })))),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 150));
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).message).toMatch(/manual verification/);
    expect(publishes).toBe(1);
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("PUBLISH_UNKNOWN");
  });

  it("a 429 changes nothing server-side: no re-read, no auto-resend", async () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED");
    let publishes = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s.", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    await new Promise((r) => setTimeout(r, 250));
    expect((err as ApiError).status).toBe(429);
    expect(publishes).toBe(1);
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
  });

  it("unauthenticated: rejects with a 401 and sends nothing", async () => {
    const client = appLikeClient();
    seedCaches(client, "APPROVED");
    useAuthStore.setState({ status: "unauthenticated", accessToken: null, refreshToken: null });
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    let err: unknown;
    await act(async () => {
      err = await result.current.mutateAsync().catch((e) => e);
    });
    expect((err as ApiError).status).toBe(401);
    expect(reqs()).toEqual([]);
  });

  it("network failures are not retried, even if the client asks for mutation retries", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: 3, retryDelay: 1 }, queries: { retry: 0 } } });
    seedCaches(client, "APPROVED");
    let publishes = 0;
    server.use(
      http.post(`${P()}/publish`, () => {
        publishes++;
        return HttpResponse.error();
      }),
      http.get(P(), () => HttpResponse.json(envelope(makePost({ workflow_status: "APPROVED" })))),
    );
    const { result } = renderHook(() => usePublishGmbPost("post-1"), { wrapper: wrap(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(publishes).toBe(1);
  });
});

describe("GMB-12C — a PENDING image is re-read until it settles", () => {
  it("polls only while an image is PENDING", () => {
    expect(postImagePollInterval(makePost({ image_status: "PENDING" }))).toBe(GMB_POST_IMAGE_POLL_MS);
    for (const s of [null, "SUCCEEDED", "FAILED", "SKIPPED", "EXPIRED"] as const) {
      expect(postImagePollInterval(makePost({ image_status: s }))).toBe(false);
    }
    expect(postImagePollInterval(undefined)).toBe(false);
    const meta = { page: 1, page_size: 20, total: 2 };
    expect(pageImagePollInterval({ items: [makePost(), makePost({ id: "p2", image_status: "PENDING" })], meta })).toBe(
      GMB_POST_IMAGE_POLL_MS,
    );
    expect(pageImagePollInterval({ items: [makePost({ image_status: "SUCCEEDED" })], meta })).toBe(false);
    expect(pageImagePollInterval(undefined)).toBe(false);
  });

  it("the post detail re-reads a PENDING image and stops once it settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let gets = 0;
      server.use(
        http.get(P(), () => {
          gets += 1;
          return HttpResponse.json(envelope(makePost({ image_status: gets === 1 ? "PENDING" : "SUCCEEDED" })));
        }),
      );
      const { result } = renderHook(() => useGmbPost("post-1"), { wrapper: wrap(makeAppDefaultsQueryClient()) });
      await waitFor(() => expect(result.current.data?.image_status).toBe("PENDING"));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(GMB_POST_IMAGE_POLL_MS);
      });
      await waitFor(() => expect(result.current.data?.image_status).toBe("SUCCEEDED"));
      expect(gets).toBe(2);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(GMB_POST_IMAGE_POLL_MS * 3);
      });
      expect(gets).toBe(2); // settled: no further reads
    } finally {
      vi.useRealTimers();
    }
  });
});
