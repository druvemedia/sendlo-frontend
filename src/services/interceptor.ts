import { ensureFreshAccessToken } from "@/services/refresh";
import { ApiError } from "@/services/error";
import { ApiEnvelope, ApiErrorDetail } from "@/types/envelope";

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A FormData body (e.g. a file upload) is sent as-is, multipart — everything else is JSON. */
  body?: unknown | FormData;
  /** Defaults to true — pass false for public endpoints (login, register, refresh itself). */
  auth?: boolean;
  headers?: Record<string, string>;
  /**
   * `"json"` (default): unwrap the `{ success, data, ... }` envelope and return `data`.
   * `"blob"`: the success body is a raw binary payload (the review QR endpoint returns a
   * PNG/SVG image, not the envelope) — return the `Blob`. Errors are still JSON-enveloped
   * and surface as `ApiError` exactly like the JSON path.
   */
  responseType?: "json" | "blob";
  /** Internal — set by the single reactive-retry path below. Never pass this yourself. */
  _retried?: boolean;
}

export async function apiRequest<T>(baseUrl: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, headers: extraHeaders, responseType = "json", _retried } = options;
  const isFormData = body instanceof FormData;

  // Content-Type is omitted for FormData — the browser sets it itself, including the multipart
  // boundary, which we have no way to reproduce by hand.
  const headers: Record<string, string> = { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...extraHeaders };
  if (auth) {
    const token = await ensureFreshAccessToken();
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Network request failed", [], null);
  }

  const requestId = response.headers.get("X-Request-ID");

  // Binary endpoints (review campaign QR) bypass the envelope: on success the body IS the
  // image. On failure the backend still returns the JSON error envelope, so map it the same way.
  if (responseType === "blob") {
    if (!response.ok) {
      // A 401 here gets the same one-shot silent refresh + retry as the JSON path.
      if (auth && response.status === 401 && !_retried) {
        await ensureFreshAccessToken(0);
        return apiRequest<T>(baseUrl, path, { ...options, _retried: true });
      }
      let message = "Request failed";
      let errors: ApiErrorDetail[] = [];
      try {
        const errEnvelope = (await response.json()) as ApiEnvelope<unknown>;
        message = errEnvelope.message || message;
        errors = errEnvelope.errors ?? [];
      } catch {
        // Non-JSON error body — fall back to the generic message.
      }
      throw new ApiError(response.status, message, errors, requestId);
    }
    return (await response.blob()) as T;
  }

  let envelope: ApiEnvelope<T>;
  try {
    envelope = await response.json();
  } catch {
    throw new ApiError(response.status, "Malformed server response", [], requestId);
  }

  if (!response.ok || !envelope.success) {
    const error = new ApiError(response.status, envelope.message, envelope.errors ?? [], requestId);

    // Exactly one reactive retry on a genuine 401 from a business endpoint (not /refresh itself,
    // which has its own terminal-failure handling in refresh.ts) — absorbs clock skew or a
    // missed proactive refresh window. Never loop.
    if (auth && response.status === 401 && !_retried) {
      await ensureFreshAccessToken(0); // force a refresh attempt
      return apiRequest<T>(baseUrl, path, { ...options, _retried: true });
    }

    throw error;
  }

  return envelope.data as T;
}
