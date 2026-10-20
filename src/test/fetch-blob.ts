/**
 * The `Blob` class that `fetch` responses produce in the CURRENT test environment.
 *
 * Under Vitest's jsdom environment the global `Blob` is jsdom's own class, while `fetch`/`Response` stay Node's
 * native (undici) ones, so `await response.blob()` is a `node:buffer` Blob — a real Blob, but not an instance of
 * jsdom's global `Blob`. In a browser both come from the same realm (and the app only hands the blob to
 * `URL.createObjectURL`), so asserting `toBeInstanceOf(Blob)` there would test the jsdom/Node seam, not the app.
 *
 * Derived from an actual `Response` rather than hard-coded, so it stays correct if the environment ever exposes one
 * `Blob` for both. Tests still check by constructor identity — never by duck typing — plus the exact bytes.
 */
export async function fetchBlobClass(): Promise<typeof Blob> {
  const probe = await new Response(new Uint8Array(0)).blob();
  return probe.constructor as typeof Blob;
}

/** The bytes of a blob, for exact content assertions. */
export async function blobBytes(blob: Blob): Promise<number[]> {
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}
