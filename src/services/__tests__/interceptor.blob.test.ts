import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../test/msw/server";
import { apiRequest } from "@/services/interceptor";
import { ApiError } from "@/services/error";
import { blobBytes, fetchBlobClass } from "@/test/fetch-blob";

const BASE = "http://api.test";

async function captureError(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    if (e instanceof Error) return e;
    throw e;
  }
  throw new Error("expected the call to reject, but it resolved");
}

/**
 * FRONTEND-1 Scope B added a `responseType: "blob"` branch to `apiRequest` for
 * the review campaign QR endpoint, which returns a raw PNG/SVG body instead of
 * the `{ success, data, ... }` envelope. Errors on that route are still
 * JSON-enveloped and must surface as `ApiError`, unchanged.
 */
describe("apiRequest responseType: 'blob'", () => {
  it("returns the raw Blob on a 2xx binary response", async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]); // PNG magic
    server.use(
      http.get(`${BASE}/review/campaigns/c1/qr`, () =>
        HttpResponse.arrayBuffer(bytes.buffer, {
          status: 200,
          headers: { "Content-Type": "image/png" },
        }),
      ),
    );

    const blob = await apiRequest<Blob>(BASE, "/review/campaigns/c1/qr?format=png", {
      auth: false,
      responseType: "blob",
    });

    // A real Blob of the fetch realm (see `fetchBlobClass`), carrying exactly the bytes that were served.
    expect(blob).toBeInstanceOf(await fetchBlobClass());
    expect(blob.type).toContain("image/png");
    expect(blob.size).toBe(bytes.byteLength);
    expect(await blobBytes(blob)).toEqual(Array.from(bytes));
  });

  it("the Blob check is strict: only a Blob from fetch's own realm passes, never a look-alike", async () => {
    const FetchBlob = await fetchBlobClass();
    // Exactly what `apiRequest` returns for a blob route: `await response.blob()`.
    expect(await new Response(new Uint8Array([1, 2, 3])).blob()).toBeInstanceOf(FetchBlob);
    // A plain object shaped like a Blob, or one claiming to be one, is not accepted.
    expect({ size: 3, type: "image/png", arrayBuffer: async () => new ArrayBuffer(3) }).not.toBeInstanceOf(FetchBlob);
    expect({ [Symbol.toStringTag]: "Blob", size: 3, type: "image/png" }).not.toBeInstanceOf(FetchBlob);
    // The realm seam this guards: when the test environment's global Blob is a different class (jsdom), its blobs
    // are not fetch-realm blobs either — so asserting against the global `Blob` would test the environment.
    if (FetchBlob !== Blob) expect(new Blob(["x"])).not.toBeInstanceOf(FetchBlob);
  });

  it("maps a JSON error envelope on a blob route to ApiError (status + message + code)", async () => {
    server.use(
      http.get(`${BASE}/review/campaigns/missing/qr`, () =>
        HttpResponse.json(
          {
            success: false,
            message: "Campaign not found",
            errors: [{ code: "NOT_FOUND", message: "not found" }],
            data: null,
            metadata: { request_id: "req-qr-404", page: null, page_size: null, total: null },
          },
          { status: 404, headers: { "X-Request-ID": "req-qr-404" } },
        ),
      ),
    );

    const err = (await captureError(
      apiRequest<Blob>(BASE, "/review/campaigns/missing/qr?format=svg", {
        auth: false,
        responseType: "blob",
      }),
    )) as ApiError;

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(404);
    expect(err.message).toBe("Campaign not found");
    expect(err.code).toBe("NOT_FOUND");
    expect(err.requestId).toBe("req-qr-404");
  });

  it("falls back to a generic message when a blob route errors with a non-JSON body", async () => {
    server.use(
      http.get(
        `${BASE}/review/campaigns/boom/qr`,
        () =>
          new HttpResponse("upstream exploded", {
            status: 502,
            headers: { "Content-Type": "text/plain" },
          }),
      ),
    );

    const err = (await captureError(
      apiRequest<Blob>(BASE, "/review/campaigns/boom/qr?format=png", {
        auth: false,
        responseType: "blob",
      }),
    )) as ApiError;

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(502);
    expect(err.message).toBe("Request failed");
  });
});
