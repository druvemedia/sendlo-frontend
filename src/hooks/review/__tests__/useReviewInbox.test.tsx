import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, errorEnvelope, makeQueryClient, setAuthenticated } from "@/test/review-test-utils";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import { useReviewInboxFeedback, useReviewInboxReviews } from "@/hooks/review/useReviewInbox";

beforeEach(() => setAuthenticated());

function wrap() {
  const client = makeQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

function envelopeWithMeta<T>(data: T, page: number, page_size: number, total: number) {
  return { success: true, message: "ok", data, errors: [], metadata: { request_id: "r", page, page_size, total } };
}

describe("useReviewInboxReviews / useReviewInboxFeedback (GAP-3)", () => {
  it("fetches reviews and exposes the real total from metadata", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, () =>
        HttpResponse.json(envelopeWithMeta([{ id: "r1" }], 1, 20, 45)),
      ),
    );
    const { client, Wrapper } = wrap();
    const { result } = renderHook(() => useReviewInboxReviews({ business_id: "b1" }), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(1);
    expect(result.current.data?.meta.total).toBe(45);
    expect(
      client.getQueryData(qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25)),
    ).toBeTruthy();
  });

  it("a different business_id produces a different query — no stale cross-business data", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, ({ request }) => {
        const bid = new URL(request.url).searchParams.get("business_id");
        return HttpResponse.json(envelopeWithMeta([{ id: `r-${bid}` }], 1, 25, 1));
      }),
    );
    const { Wrapper } = wrap();
    const { result, rerender } = renderHook(
      ({ businessId }: { businessId: string }) => useReviewInboxReviews({ business_id: businessId }),
      { wrapper: Wrapper, initialProps: { businessId: "b1" } },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items[0]).toEqual({ id: "r-b1" });

    rerender({ businessId: "b2" });
    // A brand-new key means a brand-new query — it must NOT keep showing b1's
    // cached rows while b2 loads.
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data?.items[0]).toEqual({ id: "r-b2" }));
  });

  it("changing the page, or any filter, produces a distinct query key", () => {
    const base = qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25);
    const differentPage = qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 2, 25);
    const differentRating = qk.reviewInboxReviews("b1", undefined, undefined, 5, undefined, undefined, 1, 25);
    const differentCampaign = qk.reviewInboxReviews("b1", "c1", undefined, undefined, undefined, undefined, 1, 25);
    expect(base).not.toEqual(differentPage);
    expect(base).not.toEqual(differentRating);
    expect(base).not.toEqual(differentCampaign);
  });

  it("an errored fetch does not affect a sibling query for a different business (no cross-poisoning)", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/reviews`, ({ request }) => {
        const bid = new URL(request.url).searchParams.get("business_id");
        if (bid === "bad") return HttpResponse.json(errorEnvelope("boom"), { status: 500 });
        return HttpResponse.json(envelopeWithMeta([{ id: "ok" }], 1, 25, 1));
      }),
    );
    const { Wrapper } = wrap();
    const bad = renderHook(() => useReviewInboxReviews({ business_id: "bad" }), { wrapper: Wrapper });
    const good = renderHook(() => useReviewInboxReviews({ business_id: "good" }), { wrapper: Wrapper });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
    await waitFor(() => expect(good.result.current.isSuccess).toBe(true));
    expect(bad.result.current.error).toBeInstanceOf(ApiError);
    expect(good.result.current.data?.items).toEqual([{ id: "ok" }]);
  });

  it("useReviewInboxFeedback is disabled (does not fetch) when its `enabled` flag is false", async () => {
    let calls = 0;
    server.use(
      http.get(`${REVIEW_BASE}/review/feedback`, () => {
        calls += 1;
        return HttpResponse.json(envelopeWithMeta([], 1, 25, 0));
      }),
    );
    const { Wrapper } = wrap();
    const { result } = renderHook(() => useReviewInboxFeedback({ business_id: "b1" }, false), {
      wrapper: Wrapper,
    });
    expect(result.current.fetchStatus).toBe("idle");
    await new Promise((r) => setTimeout(r, 10));
    expect(calls).toBe(0);
  });
});
