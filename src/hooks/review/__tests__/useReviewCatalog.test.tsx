import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, makeQueryClient, setAuthenticated } from "@/test/review-test-utils";
import { qk } from "@/lib/queryKeys";
import { useReviewCatalog } from "@/hooks/review/useReviewCatalog";

beforeEach(() => setAuthenticated());

function wrap() {
  const client = makeQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

describe("useReviewCatalog (GAP-5)", () => {
  it("fetches active-only by default, keyed separately from include_inactive=true", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/catalog`, ({ request }) => {
        const includeInactive = new URL(request.url).searchParams.get("include_inactive");
        return HttpResponse.json(
          envelope({
            niches: includeInactive
              ? [
                  { id: "n1", slug: "salon", name: "Salon", is_active: true, services: [] },
                  { id: "n2", slug: "old", name: "Old Niche", is_active: false, services: [] },
                ]
              : [{ id: "n1", slug: "salon", name: "Salon", is_active: true, services: [] }],
          }),
        );
      }),
    );
    const { client, Wrapper } = wrap();

    const { result } = renderHook(() => useReviewCatalog(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.niches).toHaveLength(1);
    expect(client.getQueryData(qk.reviewCatalog(false))).toBeTruthy();

    const { result: r2 } = renderHook(() => useReviewCatalog(true), { wrapper: Wrapper });
    await waitFor(() => expect(r2.current.isSuccess).toBe(true));
    expect(r2.current.data?.niches).toHaveLength(2);
    expect(client.getQueryData(qk.reviewCatalog(true))).toBeTruthy();
  });
});
