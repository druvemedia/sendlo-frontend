export interface ApiErrorDetail {
  code?: string; // present for AppException-raised errors (401/403/404/409/429/502)
  field?: string; // present for Pydantic request-validation errors (422) and usage-limit 403s
  message: string;
  type?: string;
  limit?: number; // present on the usage-limit-exceeded 403 shape — see ApiError.isUsageLimitError
  current?: number;
  /** GMB-11F/12G-1: a stable pre-generation block code on a GMB 422 (e.g. `"TOPIC_UNRELATED"`). Read it
   * only through `gmbBlockReason` (`src/lib/gmbErrors.ts`); never render it. */
  block_reason?: string;
}

export interface ApiResponseMetadata {
  request_id: string | null;
  page: number | null;
  page_size: number | null;
  total: number | null;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: ApiErrorDetail[];
  metadata: ApiResponseMetadata | null;
}
