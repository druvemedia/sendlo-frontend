import { ensureFreshAccessToken } from "@/services/refresh";
import { ApiError } from "@/services/error";
import { useAuthStore } from "@/store/authStore";
import { ApiEnvelope, ApiErrorDetail } from "@/types/envelope";

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A FormData body (e.g. a file upload) is sent as-is, multipart — everything else is JSON. */
  body?: unknown | FormData;
  /** Defaults to true — pass false for public endpoints (sign-in, recovery, refresh itself). */
  auth?: boolean;
  headers?: Record<string, string>;
  /**
   * `"json"` (default): unwrap the `{ success, data, ... }` envelope and return `data`.
   * `"blob"`: the success body is a raw binary payload (the review QR endpoint returns a
   * PNG/SVG image, not the envelope) — return the `Blob`. Errors are still JSON-enveloped
   * and surface as `ApiError` exactly like the JSON path.
   */
  responseType?: "json" | "blob";
  /**
   * Defaults to true: a 401 triggers one silent refresh + resend. Pass false for an endpoint whose 401 means "the
   * credential in the BODY is wrong" (re-verification by code), where a resend can only repeat the same
   * wrong answer and count it against the attempt limit twice.
   */
  reauthOn401?: boolean;
  /** Internal — set by the single reactive-retry path below. Never pass this yourself. */
  _retried?: boolean;
  /** Internal — the session the request was made in, kept for the retry. Never pass this yourself. */
  _session?: number;
}

/** Fixed text on purpose: nothing of the request or its answer may reach whoever is signed in now. */
const sessionChanged = () =>
  new ApiError(401, "The session changed", [{ code: "SESSION_CHANGED", message: "The session changed" }], null);

/**
 * Shared implementation returning the full envelope. `apiRequest` (below)
 * unwraps `.data` — the shape every existing caller expects. `apiRequestWithMeta`
 * additionally exposes `.metadata` (`{page, page_size, total, request_id}`) for
 * the few endpoints — GAP-3's owner inbox — that are genuinely paginated and
 * need a real `total`, not just "fewer than page_size back". Everything else
 * about the request (auth header, session check, 401 retry-once, error mapping, the blob
 * escape hatch) is identical between the two; nothing about `apiRequest`'s own
 * behavior changes.
 */
async function request<T>(
  baseUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const { method = "GET", body, auth = true, headers: extraHeaders, responseType = "json", reauthOn401 = true } = options;
  // A caller that opted out is treated as already retried, so neither 401 path below resends.
  const _retried = options._retried || !reauthOn401;
  const isFormData = body instanceof FormData;
  // The request belongs to the session it was made in. After a sign-out or another sign-in in this tab it is never
  // sent (again): that would do what one account asked for with another one's token.
  const session = options._session ?? useAuthStore.getState().sessionNumber;
  const hasSessionChanged = () => auth && useAuthStore.getState().sessionNumber !== session;
  /** A late answer isn't for the next account. With nobody signed in it still goes to its caller (e.g. the receipt of
   * a deletion request, which itself ends the session). */
  const refuseForNextSession = () => {
    if (hasSessionChanged() && useAuthStore.getState().refreshToken) throw sessionChanged();
  };
  const retry = async () => {
    if (hasSessionChanged()) throw sessionChanged();
    await ensureFreshAccessToken(0); // force a refresh attempt
    return request<T>(baseUrl, path, { ...options, _retried: true, _session: session });
  };

  // Content-Type is omitted for FormData — the browser sets it itself, including the multipart
  // boundary, which we have no way to reproduce by hand.
  const headers: Record<string, string> = { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...extraHeaders };
  if (auth) {
    const token = await ensureFreshAccessToken();
    if (hasSessionChanged()) throw sessionChanged(); // while waiting for the token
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
      if (auth && response.status === 401 && !_retried) return retry();
      let message = "Request failed";
      let errors: ApiErrorDetail[] = [];
      try {
        const errEnvelope = (await response.json()) as ApiEnvelope<unknown>;
        message = errEnvelope.message || message;
        errors = errEnvelope.errors ?? [];
      } catch {
        // Non-JSON error body — fall back to the generic message.
      }
      refuseForNextSession();
      throw new ApiError(response.status, message, errors, requestId);
    }
    // Callers using responseType:"blob" go through `apiRequest`, which returns
    // `.data` — wrap the blob so both code paths share this one `request()`.
    const blob = await response.blob();
    refuseForNextSession();
    return { success: true, message: "ok", data: blob as unknown as T, errors: [], metadata: null };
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
    if (auth && response.status === 401 && !_retried) return retry();

    refuseForNextSession();
    throw error;
  }

  refuseForNextSession();
  return envelope;
}

export async function apiRequest<T>(baseUrl: string, path: string, options: RequestOptions = {}): Promise<T> {
  const envelope = await request<T>(baseUrl, path, options);
  return envelope.data as T;
}

/** See `request()`'s docstring above. Same request/auth/error/retry behavior
 * as `apiRequest`, plus the envelope's `metadata`. */
export async function apiRequestWithMeta<T>(
  baseUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T; metadata: ApiEnvelope<T>["metadata"] }> {
  const envelope = await request<T>(baseUrl, path, options);
  return { data: envelope.data as T, metadata: envelope.metadata };
}
