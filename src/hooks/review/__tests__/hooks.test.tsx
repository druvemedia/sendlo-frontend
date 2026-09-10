import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, makeQueryClient, setAuthenticated } from "@/test/review-test-utils";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";
import {
  useCreateBusiness,
  useDeleteBusiness,
  useReviewBusinesses,
} from "@/hooks/review/useReviewBusinesses";
import { useSetCampaignActive } from "@/hooks/review/useReviewCampaigns";
import { useServiceOfferings, useSetServiceOfferings } from "@/hooks/review/useReviewServices";

beforeEach(() => setAuthenticated());

function wrap() {
  const client = makeQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

describe("review hooks — keys, invalidation, errors", () => {
  it("useReviewBusinesses lists via GET /review/businesses and caches under qk.reviewBusinesses", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, ({ request }) => {
        expect(request.headers.get("Authorization")).toMatch(/^Bearer /);
        return HttpResponse.json(envelope([{ id: "b1", name: "Acme", is_active: true }]));
      }),
    );
    const { client, Wrapper } = wrap();
    const { result } = renderHook(() => useReviewBusinesses(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
    expect(client.getQueryData(qk.reviewBusinesses)).toBeTruthy();
  });

  it("useCreateBusiness invalidates the list and seeds the detail cache", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses`, () => HttpResponse.json(envelope([]))),
      http.post(`${REVIEW_BASE}/review/businesses`, async ({ request }) => {
        const body = (await request.json()) as { name: string };
        return HttpResponse.json(envelope({ id: "b9", name: body.name, is_active: true }));
      }),
    );
    const { client, Wrapper } = wrap();
    await client.prefetchQuery({ queryKey: qk.reviewBusinesses, queryFn: () => Promise.resolve([]) });
    const spy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useCreateBusiness(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ name: "New Co" });
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: qk.reviewBusinesses });
    expect(client.getQueryData(qk.reviewBusiness("b9"))).toMatchObject({ id: "b9", name: "New Co" });
  });

  it("useDeleteBusiness removes the whole business subtree", async () => {
    server.use(http.delete(`${REVIEW_BASE}/review/businesses/b1`, () => HttpResponse.json(envelope(null, "deleted"))));
    const { client, Wrapper } = wrap();
    client.setQueryData(qk.reviewBusiness("b1"), { id: "b1" });
    client.setQueryData(qk.reviewLocations("b1"), []);
    client.setQueryData(qk.reviewContext("b1"), { versions: [] });
    const { result } = renderHook(() => useDeleteBusiness(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync("b1");
    });
    expect(client.getQueryData(qk.reviewBusiness("b1"))).toBeUndefined();
    expect(client.getQueryData(qk.reviewLocations("b1"))).toBeUndefined();
    expect(client.getQueryData(qk.reviewContext("b1"))).toBeUndefined();
  });

  it("useSetCampaignActive is optimistic and rolls back on error", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/campaigns/c1/deactivate`, () =>
        HttpResponse.json(errorEnvelope("boom", [{ code: "CONFLICT", message: "boom" }]), { status: 409 }),
      ),
    );
    const { client, Wrapper } = wrap();
    client.setQueryData(qk.reviewCampaign("c1"), { id: "c1", is_active: true });
    client.setQueryData(qk.reviewCampaigns("loc1"), [{ id: "c1", is_active: true }]);
    const { result } = renderHook(() => useSetCampaignActive("loc1", "c1"), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync(false).catch(() => {});
    });

    // rolled back to active:true
    expect(client.getQueryData(qk.reviewCampaign("c1"))).toMatchObject({ is_active: true });
    expect((client.getQueryData(qk.reviewCampaigns("loc1")) as Array<{ is_active: boolean }>)[0].is_active).toBe(true);
  });

  it("useSetServiceOfferings writes the response into the offerings cache (PUT)", async () => {
    let method = "";
    server.use(
      http.put(`${REVIEW_BASE}/review/businesses/b1/services`, async ({ request }) => {
        method = request.method;
        return HttpResponse.json(envelope({ niche_id: "n1", services: [{ id: "s1", is_enabled: true }] }));
      }),
    );
    const { client, Wrapper } = wrap();
    const { result } = renderHook(() => useSetServiceOfferings("b1"), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ enabled_service_ids: ["s1"] });
    });
    expect(method).toBe("PUT");
    expect(client.getQueryData(qk.reviewServiceOfferings("b1"))).toMatchObject({ niche_id: "n1" });
  });

  it("surfaces a 404 as ApiError(status 404) to the caller", async () => {
    server.use(
      http.get(`${REVIEW_BASE}/review/businesses/b1/services`, () =>
        HttpResponse.json(errorEnvelope("not found", [{ code: "NOT_FOUND", message: "not found" }]), { status: 404 }),
      ),
    );
    const { Wrapper } = wrap();
    const { result } = renderHook(() => useServiceOfferings("b1"), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect((result.current.error as ApiError).status).toBe(404);
  });
});
