import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import { makePost } from "@/test/gmb-test-utils";
import type { GmbPostUpdateInput } from "@/types/gmb";

const BASE = "http://gmb.test/api/v1";
const env = <T,>(data: T, metadata: unknown = null) => ({ success: true, message: "ok", data, errors: [], metadata });

function capture(method: "get" | "post" | "put", path: string, respond: unknown, metadata: unknown = null) {
  const seen = { url: "", method: "", raw: "", auth: null as string | null };
  server.use(
    http[method](`${BASE}${path}`, async ({ request }) => {
      seen.url = request.url;
      seen.method = request.method;
      seen.raw = await request.text();
      seen.auth = request.headers.get("Authorization");
      return HttpResponse.json(env(respond, metadata));
    }),
  );
  return seen;
}

describe("api/gmb — Local Posts", () => {
  it("generate UPDATE → POST /posts/generate with post_type and only the fields given", async () => {
    const seen = capture("post", "/gmb/locations/loc-1/posts/generate", makePost());
    const post = await gmb.generatePost("loc-1", { post_type: "UPDATE", topic: "New autumn menu", cta_text: "Try it today" });
    expect(seen.method).toBe("POST");
    expect(seen.auth).toBe("Bearer test-access-token");
    expect(JSON.parse(seen.raw)).toEqual({ post_type: "UPDATE", topic: "New autumn menu", cta_text: "Try it today" });
    expect(post.id).toBe("post-1");
  });

  it("generate OFFER carries offer_details; generate EVENT carries event_details", async () => {
    const seen = capture("post", "/gmb/locations/loc-1/posts/generate", makePost({ post_type: "OFFER" }));
    await gmb.generatePost("loc-1", { post_type: "OFFER", offer_details: "20% off pastries" });
    expect(JSON.parse(seen.raw)).toEqual({ post_type: "OFFER", offer_details: "20% off pastries" });
    await gmb.generatePost("loc-1", { post_type: "EVENT", event_details: "Latte art night" });
    expect(JSON.parse(seen.raw)).toEqual({ post_type: "EVENT", event_details: "Latte art night" });
  });

  it("generate never sends unknown keys (the endpoint forbids extras) or undefined ones", async () => {
    const seen = capture("post", "/gmb/locations/loc-1/posts/generate", makePost());
    await gmb.generatePost("loc-1", { post_type: "UPDATE", topic: undefined, hack: "x" } as never);
    expect(JSON.parse(seen.raw)).toEqual({ post_type: "UPDATE" });
  });

  it("list → GET with page & page_size; returns items + meta (no has_next)", async () => {
    const seen = capture("get", "/gmb/locations/loc-1/posts", [makePost()], { request_id: "r", page: 2, page_size: 20, total: 41 });
    const result = await gmb.listPosts("loc-1", 2, 20);
    const params = new URL(seen.url).searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("20");
    expect(result).toEqual({ items: [makePost()], meta: { page: 2, page_size: 20, total: 41 } });
    expect(result).not.toHaveProperty("has_next");
  });

  it("list falls back to the requested page/size and the item count without metadata", async () => {
    capture("get", "/gmb/locations/loc-1/posts", [makePost(), makePost({ id: "post-2" })], null);
    expect((await gmb.listPosts("loc-1", 1, 20)).meta).toEqual({ page: 1, page_size: 20, total: 2 });
  });

  it("get → GET /posts/{id}", async () => {
    capture("get", "/gmb/posts/post-1", makePost());
    expect(await gmb.getPost("post-1")).toEqual(makePost());
  });

  it("update → PUT with ALL FIVE editable fields, including explicit nulls", async () => {
    const seen = capture("put", "/gmb/posts/post-1", makePost({ workflow_status: "EDITED" }));
    await gmb.updatePost("post-1", { title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null });
    expect(seen.method).toBe("PUT");
    expect(JSON.parse(seen.raw)).toEqual({ title: null, body: "A body that is long enough.", cta_text: null, cta_action_type: null, cta_url: null });
    expect(Object.keys(JSON.parse(seen.raw)).sort()).toEqual(["body", "cta_action_type", "cta_text", "cta_url", "title"]);
  });

  it("update sends a structured CTA exactly as given", async () => {
    const seen = capture("put", "/gmb/posts/post-1", makePost());
    await gmb.updatePost("post-1", { title: "T", body: "Body long enough here.", cta_text: "Order now", cta_action_type: "ORDER", cta_url: "https://acme.example/order" });
    expect(JSON.parse(seen.raw)).toEqual({ title: "T", body: "Body long enough here.", cta_text: "Order now", cta_action_type: "ORDER", cta_url: "https://acme.example/order" });
  });

  it("update strips unknown keys", async () => {
    const seen = capture("put", "/gmb/posts/post-1", makePost());
    await gmb.updatePost("post-1", { title: null, body: "Body long enough here.", cta_text: null, cta_action_type: null, cta_url: null, id: "x" } as unknown as GmbPostUpdateInput);
    expect(Object.keys(JSON.parse(seen.raw)).sort()).toEqual(["body", "cta_action_type", "cta_text", "cta_url", "title"]);
  });

  it.each([
    ["only a body (a 'changed fields' patch)", { body: "Body long enough here." }],
    ["a missing cta_url (would silently clear the CTA)", { title: null, body: "Body long enough here.", cta_text: null, cta_action_type: "ORDER" }],
    ["a missing cta_action_type", { title: null, body: "Body long enough here.", cta_text: null, cta_url: null }],
    ["an undefined title", { title: undefined, body: "Body long enough here.", cta_text: null, cta_action_type: null, cta_url: null }],
    ["a non-string body", { title: null, body: null, cta_text: null, cta_action_type: null, cta_url: null }],
    ["an empty object", {}],
    ["undefined", undefined],
  ])("update REFUSES %s — nothing reaches the network", async (_label, bad) => {
    let requests = 0;
    server.use(
      http.put(`${BASE}/gmb/posts/post-1`, () => {
        requests++;
        return HttpResponse.json(env(makePost()));
      }),
    );
    await expect(gmb.updatePost("post-1", bad as never)).rejects.toThrow(/must state/i);
    expect(requests).toBe(0);
  });

  it("approve → POST /approve with NO body", async () => {
    const seen = capture("post", "/gmb/posts/post-1/approve", makePost({ workflow_status: "APPROVED" }));
    await gmb.approvePost("post-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("publish → POST /publish with NO body", async () => {
    const seen = capture("post", "/gmb/posts/post-1/publish", makePost({ workflow_status: "PUBLISHED" }));
    await gmb.publishPost("post-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("publish and approve accept only the id: extra arguments are a type error and never reach the wire", async () => {
    const pub = capture("post", "/gmb/posts/post-1/publish", makePost());
    // @ts-expect-error — publishPost takes only the post id
    await gmb.publishPost("post-1", { body: "smuggled" });
    expect(pub.raw).toBe("");
    const app = capture("post", "/gmb/posts/post-1/approve", makePost());
    // @ts-expect-error — approvePost takes only the post id
    await gmb.approvePost("post-1", { body: "smuggled" });
    expect(app.raw).toBe("");
  });
});
