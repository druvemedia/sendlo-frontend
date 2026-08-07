export interface ApiErrorDetail {
  code?: string; // present for AppException-raised errors (401/403/404/409/429/502)
  field?: string; // present for Pydantic request-validation errors (422)
  message: string;
  type?: string;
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
