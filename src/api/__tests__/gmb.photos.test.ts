import { describe, it, expect, vi, beforeEach } from "vitest";

/* GMB-PHOTOS-1 endpoint layer: exact paths, bodies and headers. The interceptor is mocked so the multipart body
 * can be inspected directly (a real multipart request through msw/node under jsdom never resolves). */

const apiRequest = vi.fn();
const apiRequestWithMeta = vi.fn();
vi.mock("@/services/interceptor", () => ({
  apiRequest: (...args: unknown[]) => apiRequest(...args),
  apiRequestWithMeta: (...args: unknown[]) => apiRequestWithMeta(...args),
}));

import { gmb } from "@/api/gmb";

const BASE = "http://gmb.test/api/v1";

beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue(null);
  apiRequestWithMeta.mockReset().mockResolvedValue({ data: [], metadata: { page: 2, page_size: 20, total: 0 } });
});

describe("gmb photos API", () => {
  it("uploads every file as a `files` part plus the category, with the Idempotency-Key header", async () => {
    const a = new File(["a"], "a.jpg", { type: "image/jpeg" });
    const b = new File(["b"], "b.png", { type: "image/png" });
    await gmb.uploadPhotos("loc-1", [a, b], "EXTERIOR", "key-1");
    const [base, path, opts] = apiRequest.mock.calls[0];
    expect(base).toBe(BASE);
    expect(path).toBe("/gmb/locations/loc-1/photos");
    expect(opts.method).toBe("POST");
    expect(opts.headers).toEqual({ "Idempotency-Key": "key-1" });
    const form = opts.body as FormData;
    expect(form.getAll("files").map((f) => (f as File).name)).toEqual(["a.jpg", "b.png"]);
    expect(form.get("category")).toBe("EXTERIOR");
  });

  it("lists with page, page_size and an optional status filter", async () => {
    await gmb.listPhotos("loc-1", 2, 20);
    await gmb.listPhotos("loc-1", 1, 20, "FAILED");
    expect(apiRequestWithMeta.mock.calls[0][1]).toBe("/gmb/locations/loc-1/photos?page=2&page_size=20");
    expect(apiRequestWithMeta.mock.calls[1][1]).toBe("/gmb/locations/loc-1/photos?page=1&page_size=20&status=FAILED");
  });

  it("retries with the duplicate-risk flag stated explicitly", async () => {
    await gmb.retryPhoto("loc-1", "ph-1");
    await gmb.retryPhoto("loc-1", "ph-1", true);
    expect(apiRequest.mock.calls[0].slice(1)).toEqual(["/gmb/locations/loc-1/photos/ph-1/retry", { method: "POST", body: { accept_duplicate_risk: false } }]);
    expect(apiRequest.mock.calls[1][2].body).toEqual({ accept_duplicate_risk: true });
  });

  it("deletes Sendlo's copy, adding keep_on_google only when asked", async () => {
    await gmb.deletePhoto("loc-1", "ph-1");
    await gmb.deletePhoto("loc-1", "ph-1", true);
    expect(apiRequest.mock.calls[0][1]).toBe("/gmb/locations/loc-1/photos/ph-1");
    expect(apiRequest.mock.calls[1][1]).toBe("/gmb/locations/loc-1/photos/ph-1?keep_on_google=true");
    expect(apiRequest.mock.calls[0][2]).toEqual({ method: "DELETE" });
  });

  it("deletes from Google with the confirmation in the body", async () => {
    await gmb.deletePhotoFromGoogle("loc-1", "ph-1");
    expect(apiRequest.mock.calls[0].slice(1)).toEqual(["/gmb/locations/loc-1/photos/ph-1/google", { method: "DELETE", body: { confirm: true } }]);
  });

  it("reads batches, previews and syncs on their exact routes", async () => {
    await gmb.getPhotoBatch("loc-1", "b-1");
    await gmb.getPhotoImage("loc-1", "ph-1");
    await gmb.syncPhotos("loc-1");
    expect(apiRequest.mock.calls[0][1]).toBe("/gmb/locations/loc-1/photo-batches/b-1");
    expect(apiRequest.mock.calls[1].slice(1)).toEqual(["/gmb/locations/loc-1/photos/ph-1/image", { responseType: "blob" }]);
    expect(apiRequest.mock.calls[2].slice(1)).toEqual(["/gmb/locations/loc-1/photos/sync", { method: "POST" }]);
  });
});
