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
  /** GMB-12H-1: a stable code on a live-post action error (e.g. `"NOT_PUBLISHED"`). Read it only through
   * `gmbLiveActionReason` (`src/lib/gmbErrors.ts`); never render it. */
  reason?: string;
  /** GMB-AUTOFIX-P2: on 429 `PROPOSAL_LIMIT_REACHED`, when the location's monthly AI quota resets (ISO, UTC). */
  resets_at?: string;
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
