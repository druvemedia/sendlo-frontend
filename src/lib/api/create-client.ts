import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "@/store/auth.store";
import { refreshAccessToken } from "@/lib/api/refresh";
import { envelopeErrorToApiError, ApiError, type ApiEnvelope } from "@/lib/api/envelope";

// Factory for a per-microservice axios instance — one call site per backend
// service (auth-service today; instagram-service/automation-service reuse this
// once their own module passes land), never a duplicated fetch/interceptor
// implementation. Unwraps the {success,message,data,errors,metadata} envelope
// and normalizes every failure into ApiError.
export function createServiceClient(baseURL: string) {
  const client = axios.create({
    baseURL,
    timeout: 20000,
    headers: { "Content-Type": "application/json" },
  });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = useAuthStore.getState().accessToken;
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<ApiEnvelope<unknown>>) => {
      const originalRequest = error.config as
        | (InternalAxiosRequestConfig & { _retriedAuth?: boolean })
        | undefined;
      const status = error.response?.status ?? 0;
      const requestId = (error.response?.headers?.["x-request-id"] as string) ?? null;

      if (status === 401 && originalRequest && !originalRequest._retriedAuth && useAuthStore.getState().refreshToken) {
        originalRequest._retriedAuth = true;
        const newToken = await refreshAccessToken();
        if (newToken) {
          originalRequest.headers.set("Authorization", `Bearer ${newToken}`);
          return client(originalRequest);
        }
        // refreshAccessToken() already logged the store out on failure —
        // guide §04 §10 Auto-logout.
      }

      if (!error.response) {
        return Promise.reject(new ApiError(error.message || "Network error", 0));
      }
      return Promise.reject(envelopeErrorToApiError(status, error.response.data, requestId));
    }
  );

  return client;
}

// Unwraps a successful envelope response, throwing ApiError if the backend
// somehow returned success:false with a 2xx status (shouldn't happen, but the
// envelope shape allows it).
export function unwrap<T>(envelope: ApiEnvelope<T>): T {
  if (!envelope.success) {
    throw new ApiError(envelope.message, 0, { fieldErrors: envelope.errors });
  }
  return envelope.data as T;
}
