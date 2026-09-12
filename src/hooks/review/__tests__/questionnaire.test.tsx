import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import {
  REVIEW_BASE,
  envelope,
  errorEnvelope,
  makeQueryClient,
  setAuthenticated,
} from "@/test/review-test-utils";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import {
  useDiscardDraft,
  useGenerateDraft,
  usePublishDraft,
  usePublishedQuestionnaire,
  useQuestionnaireDraft,
  useQuestionnaireDrafts,
} from "@/hooks/review/useReviewQuestionnaire";

beforeEach(() => setAuthenticated());

const B = "b1";
const S = "s1";
const BASE = `${REVIEW_BASE}/review/businesses/${B}/services/${S}/questionnaire-drafts`;

function wrap() {
  const client = makeQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

const summary = (over: Record<string, unknown> = {}) => ({
  id: "v1",
  question_set_id: "qs1",
  business_id: B,
  version: 1,
  status: "DRAFT",
  generated_by: "AI",
  generation_provider: "stub",
  generation_model: "m1",
  generation_input_hash: "h",
  source_version_id: null,
  generated_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});
const full = (over: Record<string, unknown> = {}) => ({
  ...summary(over),
  generation_input_snapshot: null,
  generation_prompt_tokens: null,
  generation_completion_tokens: null,
  question_count: 1,
  questions: [
    { id: "q1", kind: "TEXT", prompt: "Why?", position: 0, is_required: true, max_length: 500, options: [] },
  ],
  ...over,
});

describe("questionnaire hooks (O-07/O-08)", () => {
  it("lists drafts under qk.reviewQuestionnaireDrafts", async () => {
    server.use(http.get(BASE, () => HttpResponse.json(envelope({ drafts: [summary()] }))));
    const { client, Wrapper } = wrap();
    const { result } = renderHook(() => useQuestionnaireDrafts(B, S), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.drafts).toHaveLength(1);
    expect(client.getQueryData(qk.reviewQuestionnaireDrafts(B, S))).toBeTruthy();
  });

  it("generate POSTs {objective}, caches the new draft detail and invalidates the list", async () => {
    let body: unknown;
    server.use(
      http.get(BASE, () => HttpResponse.json(envelope({ drafts: [] }))),
      http.post(BASE, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(full({ id: "v9", version: 2 })), { status: 200 });
      }),
    );
    const { client, Wrapper } = wrap();
    await client.prefetchQuery({
      queryKey: qk.reviewQuestionnaireDrafts(B, S),
      queryFn: () => Promise.resolve({ drafts: [] }),
    });
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useGenerateDraft(B, S), { wrapper: Wrapper });
    await result.current.mutateAsync({ objective: "focus on wait time" });
    await waitFor(() =>
      expect(client.getQueryData(qk.reviewQuestionnaireDraft(B, S, "v9"))).toBeTruthy(),
    );
    expect(body).toEqual({ objective: "focus on wait time" });
    expect(spy).toHaveBeenCalledWith({ queryKey: qk.reviewQuestionnaireDrafts(B, S) });
  });

  it("generate surfaces the 409 'set the niche' conflict as an ApiError (no retry)", async () => {
    let calls = 0;
    server.use(
      http.post(BASE, () => {
        calls += 1;
        return HttpResponse.json(
          errorEnvelope("Set the business niche before generating a questionnaire", [
            { code: "CONFLICT", message: "niche" },
          ]),
          { status: 409 },
        );
      }),
    );
    const { Wrapper } = wrap();
    const { result } = renderHook(() => useGenerateDraft(B, S), { wrapper: Wrapper });
    await expect(result.current.mutateAsync({})).rejects.toBeInstanceOf(ApiError);
    expect(calls).toBe(1);
  });

  it("publish invalidates the drafts subtree; 422 'no questions' is an ApiError", async () => {
    server.use(
      http.post(`${BASE}/v1/publish`, () =>
        HttpResponse.json(
          envelope({
            question_set_version_id: "v1",
            version: 1,
            status: "PUBLISHED",
            published_at: "2026-01-02T00:00:00Z",
            previous_version_id: null,
          }),
        ),
      ),
    );
    const { client, Wrapper } = wrap();
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => usePublishDraft(B, S), { wrapper: Wrapper });
    const res = await result.current.mutateAsync("v1");
    expect(res.status).toBe("PUBLISHED");
    expect(spy).toHaveBeenCalledWith({ queryKey: qk.reviewQuestionnaireDrafts(B, S) });
    // GAP-4: publishing also invalidates the separate live-preview cache key.
    expect(spy).toHaveBeenCalledWith({ queryKey: qk.reviewPublishedQuestionnaire(B, S) });

    server.use(
      http.post(`${BASE}/v2/publish`, () =>
        HttpResponse.json(errorEnvelope("This draft has no questions"), { status: 422 }),
      ),
    );
    const { result: r2 } = renderHook(() => usePublishDraft(B, S), { wrapper: Wrapper });
    await expect(r2.current.mutateAsync("v2")).rejects.toBeInstanceOf(ApiError);
  });

  it("discard removes the cached draft detail and invalidates the list", async () => {
    server.use(
      http.post(`${BASE}/v1/discard`, () =>
        HttpResponse.json(envelope({ question_set_version_id: "v1", status: "ARCHIVED" })),
      ),
    );
    const { client, Wrapper } = wrap();
    client.setQueryData(qk.reviewQuestionnaireDraft(B, S, "v1"), full());
    const { result } = renderHook(() => useDiscardDraft(B, S), { wrapper: Wrapper });
    await result.current.mutateAsync("v1");
    await waitFor(() =>
      expect(client.getQueryData(qk.reviewQuestionnaireDraft(B, S, "v1"))).toBeUndefined(),
    );
  });

  it("discard does NOT invalidate the published-questionnaire cache (checkpoint §10)", async () => {
    server.use(
      http.post(`${BASE}/v1/discard`, () =>
        HttpResponse.json(envelope({ question_set_version_id: "v1", status: "ARCHIVED" })),
      ),
    );
    const { client, Wrapper } = wrap();
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useDiscardDraft(B, S), { wrapper: Wrapper });
    await result.current.mutateAsync("v1");
    expect(spy).not.toHaveBeenCalledWith({ queryKey: qk.reviewPublishedQuestionnaire(B, S) });
  });

  describe("usePublishedQuestionnaire (GAP-4)", () => {
    const LIVE = `${REVIEW_BASE}/review/businesses/${B}/services/${S}/questionnaire`;

    it("fetches the published version under its own query key", async () => {
      server.use(
        http.get(LIVE, () =>
          HttpResponse.json(
            envelope({
              id: "v1",
              version: 2,
              status: "PUBLISHED",
              is_business_override: false,
              published_at: "2026-01-01T00:00:00Z",
              question_count: 1,
              questions: [
                { id: "q1", kind: "TEXT", prompt: "Why?", position: 0, is_required: true, max_length: null, options: [] },
              ],
            }),
          ),
        ),
      );
      const { client, Wrapper } = wrap();
      const { result } = renderHook(() => usePublishedQuestionnaire(B, S), { wrapper: Wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data?.version).toBe(2);
      expect(client.getQueryData(qk.reviewPublishedQuestionnaire(B, S))).toBeTruthy();
    });

    it("a 404 (nothing published yet) surfaces as an ApiError, not a crash", async () => {
      server.use(
        http.get(LIVE, () =>
          HttpResponse.json(errorEnvelope("No published questionnaire for this service yet"), { status: 404 }),
        ),
      );
      const { Wrapper } = wrap();
      const { result } = renderHook(() => usePublishedQuestionnaire(B, S), { wrapper: Wrapper });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error).toBeInstanceOf(ApiError);
      expect((result.current.error as ApiError).status).toBe(404);
    });

    it("is gated until both businessId and serviceId are set", () => {
      const { Wrapper } = wrap();
      const { result } = renderHook(() => usePublishedQuestionnaire(undefined, undefined), {
        wrapper: Wrapper,
      });
      expect(result.current.fetchStatus).toBe("idle");
    });
  });

  it("useQuestionnaireDraft 404 → ApiError, gated until versionId is set", async () => {
    server.use(
      http.get(`${BASE}/vX`, () =>
        HttpResponse.json(errorEnvelope("Questionnaire draft not found"), { status: 404 }),
      ),
    );
    const { Wrapper } = wrap();
    const { result, rerender } = renderHook(
      ({ v }: { v?: string }) => useQuestionnaireDraft(B, S, v),
      { wrapper: Wrapper, initialProps: {} as { v?: string } },
    );
    expect(result.current.fetchStatus).toBe("idle");
    rerender({ v: "vX" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
  });
});
