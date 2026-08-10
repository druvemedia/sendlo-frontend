import { ensureFreshAccessToken } from "@/services/refresh";
import { ApiError } from "@/services/error";
import { ApiEnvelope } from "@/types/envelope";

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  /** A FormData body (e.g. a file upload) is sent as-is, multipart — everything else is JSON. */
  body?: unknown | FormData;
  /** Defaults to true — pass false for public endpoints (login, register, refresh itself). */
  auth?: boolean;
  headers?: Record<string, string>;
  /** Internal — set by the single reactive-retry path below. Never pass this yourself. */
  _retried?: boolean;
}

export async function apiRequest<T>(baseUrl: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, headers: extraHeaders, _retried } = options;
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
