import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { QueryClient } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";

vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import { patchPost } from "@/hooks/gmb/useGmbPosts";
import { qk } from "@/lib/queryKeys";
import { GMB_BASE, makePost } from "@/test/gmb-test-utils";
import type { GmbPagedResult, GmbPost } from "@/types/gmb";

/** POST-MGMT-1: the list view on the wire and in the cache. */
describe("api — listPosts view", () => {
  function captureUrl() {
    const seen = { url: "" };
    server.use(
      http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, ({ request }) => {
        seen.url = request.url;
        return HttpResponse.json({ success: true, message: "ok", data: [], errors: [], metadata: null });
      }),
    );
    return seen;
  }

  it("sends ?status= only when a view is given (no view = the original unfiltered request)", async () => {
    const seen = captureUrl();
    await gmb.listPosts("loc-1", 1, 20, "published");
    expect(new URL(seen.url).searchParams.get("status")).toBe("published");
    await gmb.listPosts("loc-1", 1, 20);
    expect(new URL(seen.url).searchParams.has("status")).toBe(false);
  });

  it("each view has its own cache entry under the location's posts prefix", () => {
    expect(qk.gmbPosts("loc-1", 1, 20, "drafts")).not.toEqual(qk.gmbPosts("loc-1", 1, 20, "published"));
    expect(qk.gmbPosts("loc-1", 1, 20)).toEqual(qk.gmbPosts("loc-1", 1, 20, "all"));
    expect(qk.gmbPosts("loc-1", 1, 20, "drafts").slice(0, 4)).toEqual([...qk.gmbPostsAll("loc-1")]);
  });
});

describe("patchPost — moving between views", () => {
  const page = (items: GmbPost[]): GmbPagedResult<GmbPost> => ({ items, meta: { page: 1, page_size: 20, total: items.length } });

  function seed() {
    const client = new QueryClient();
    const draft = makePost({ id: "p1", workflow_status: "GENERATED" });
    client.setQueryData(qk.gmbPosts("loc-1", 1, 20, "all"), page([draft]));
    client.setQueryData(qk.gmbPosts("loc-1", 1, 20, "drafts"), page([draft]));
    client.setQueryData(qk.gmbPosts("loc-1", 1, 20, "pending"), page([]));
    return { client, draft };
  }

  it("a workflow change re-reads the location's filtered views; the 'all' view is patched in place", () => {
    const { client, draft } = seed();
    patchPost(client, { ...draft, workflow_status: "APPROVED" });
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "drafts"))?.isInvalidated).toBe(true);
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "pending"))?.isInvalidated).toBe(true);
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "all"))?.isInvalidated).toBe(false);
    expect((client.getQueryData(qk.gmbPosts("loc-1", 1, 20, "all")) as GmbPagedResult<GmbPost>).items[0].workflow_status).toBe("APPROVED");
  });

  it("discard and restore change membership of 'all' (which excludes DISCARDED), so 'all' is re-read too", () => {
    const { client, draft } = seed();
    patchPost(client, { ...draft, workflow_status: "DISCARDED" });
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "all"))?.isInvalidated).toBe(true);

    const restored = new QueryClient();
    const discarded = makePost({ id: "p1", workflow_status: "DISCARDED" });
    restored.setQueryData(qk.gmbPosts("loc-1", 1, 20, "all"), page([]));
    restored.setQueryData(qk.gmbPosts("loc-1", 1, 20, "discarded"), page([discarded]));
    patchPost(restored, { ...discarded, workflow_status: "GENERATED" });
    expect(restored.getQueryState(qk.gmbPosts("loc-1", 1, 20, "all"))?.isInvalidated).toBe(true);
  });

  it("an edit that keeps the workflow state only patches the row (no re-read)", () => {
    const { client, draft } = seed();
    patchPost(client, { ...draft, edited_body: "New text" });
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "drafts"))?.isInvalidated).toBe(false);
    expect((client.getQueryData(qk.gmbPosts("loc-1", 1, 20, "drafts")) as GmbPagedResult<GmbPost>).items[0].edited_body).toBe("New text");
  });
});
