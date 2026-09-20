import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";

vi.mock("@/services/refresh", () => ({
  ensureFreshAccessToken: vi.fn().mockResolvedValue("test-access-token"),
  isCredentialRejection: () => false,
}));

import { gmb } from "@/api/gmb";
import { makeReply, makeReview, replyStatus } from "@/test/gmb-test-utils";

const BASE = "http://gmb.test/api/v1";
const env = <T,>(data: T, metadata: unknown = null) => ({ success: true, message: "ok", data, errors: [], metadata });

interface Seen {
  url: string;
  method: string;
  raw: string;
  auth: string | null;
}

function capture(method: "get" | "post" | "put", path: string, respond: unknown, metadata: unknown = null) {
  const seen: Seen = { url: "", method: "", raw: "", auth: null };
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

describe("api/gmb — reviews", () => {
  it("GET /gmb/locations/{id}/reviews sends page + page_size and returns items with metadata", async () => {
    const seen = capture("get", "/gmb/locations/loc-1/reviews", [makeReview()], { request_id: "r", page: 2, page_size: 20, total: 41 });
    const result = await gmb.listReviews("loc-1", 2, 20);

    const params = new URL(seen.url).searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("20");
    expect(seen.auth).toBe("Bearer test-access-token");
    expect(result).toEqual({ items: [makeReview()], meta: { page: 2, page_size: 20, total: 41 } });
    expect(result).not.toHaveProperty("has_next");
  });

  it("falls back to the requested page/size and the item count when metadata is missing", async () => {
    capture("get", "/gmb/locations/loc-1/reviews", [makeReview(), makeReview({ id: "rev-2" })], null);
    const result = await gmb.listReviews("loc-1", 1, 20);
    expect(result.meta).toEqual({ page: 1, page_size: 20, total: 2 });
  });

  it("an empty list is a normal result (total 0)", async () => {
    capture("get", "/gmb/locations/loc-1/reviews", [], { request_id: "r", page: 1, page_size: 20, total: 0 });
    expect(await gmb.listReviews("loc-1", 1, 20)).toEqual({ items: [], meta: { page: 1, page_size: 20, total: 0 } });
  });

  it("GET /gmb/reviews/{id} returns one review", async () => {
    capture("get", "/gmb/reviews/rev-1", makeReview());
    expect(await gmb.getReview("rev-1")).toEqual(makeReview());
  });

  it("POST /gmb/locations/{id}/sync is a bodyless POST", async () => {
    const seen = capture("post", "/gmb/locations/loc-1/sync", null);
    await gmb.syncReviews("loc-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });
});

describe("api/gmb — reply workflow", () => {
  const reply = replyStatus(makeReply());

  it("generate → POST /reply (bodyless), returns the {status, reply} wrapper", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply", reply);
    expect(await gmb.generateReply("rev-1")).toEqual(reply);
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("regenerate → POST /reply/regenerate (bodyless)", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply/regenerate", reply);
    await gmb.regenerateReply("rev-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("get → GET /reply, including the 'none' shape with reply: null", async () => {
    capture("get", "/gmb/reviews/rev-1/reply", replyStatus(null));
    expect(await gmb.getReplyStatus("rev-1")).toEqual({ status: "none", reply: null });
  });

  it("edit → PUT /reply with exactly { reply_text }", async () => {
    const seen = capture("put", "/gmb/reviews/rev-1/reply", replyStatus(makeReply({ workflow_status: "EDITED" })));
    await gmb.updateReply("rev-1", "Thanks so much, Jane!");
    expect(seen.method).toBe("PUT");
    expect(JSON.parse(seen.raw)).toEqual({ reply_text: "Thanks so much, Jane!" });
    expect(Object.keys(JSON.parse(seen.raw))).toEqual(["reply_text"]);
  });

  it("approve → POST /reply/approve with NO body", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply/approve", reply);
    await gmb.approveReply("rev-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("publish → POST /reply/publish with NO body", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply/publish", reply);
    await gmb.publishReply("rev-1");
    expect(seen.method).toBe("POST");
    expect(seen.raw).toBe("");
  });

  it("publish cannot accept arbitrary content: extra arguments are a type error AND never reach the wire", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply/publish", reply);
    // @ts-expect-error — publishReply takes only the review id
    await gmb.publishReply("rev-1", { reply_text: "smuggled", body: "smuggled" });
    expect(seen.raw).toBe("");
    expect(seen.raw).not.toContain("smuggled");
  });

  it("approve likewise cannot carry content", async () => {
    const seen = capture("post", "/gmb/reviews/rev-1/reply/approve", reply);
    // @ts-expect-error — approveReply takes only the review id
    await gmb.approveReply("rev-1", { reply_text: "smuggled" });
    expect(seen.raw).toBe("");
  });
});
