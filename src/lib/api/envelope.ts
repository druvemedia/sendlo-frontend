// Every response from every backend service is wrapped in this exact envelope —
// see backend integration guide §02 Conventions / §03 Shared envelope.
export interface ApiEnvelopeError {
  field?: string;
  message: string;
  code?: string;
  type?: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: ApiEnvelopeError[];
  metadata: { request_id: string | null; page: number | null; page_size: number | null; total: number | null } | null;
}

// Normalized client-side error. `code` is the stable machine-readable
// AppException code (e.g. EMAIL_NOT_VERIFIED, CONFLICT, RATE_LIMITED) when
// present; `fieldErrors` carries Pydantic-style per-field validation errors.
// Branch UI on `code`/`fieldErrors`, never on `message` text (guide §07).
export class ApiError extends Error {
  status: number;
  code?: string;
  fieldErrors: ApiEnvelopeError[];
  requestId: string | null;

  constructor(
    message: string,
    status: number,
    opts: { code?: string; fieldErrors?: ApiEnvelopeError[]; requestId?: string | null } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = opts.code;
    this.fieldErrors = opts.fieldErrors ?? [];
    this.requestId = opts.requestId ?? null;
  }
}

export function envelopeErrorToApiError(status: number, body: unknown, requestId: string | null): ApiError {
  const envelope = body as Partial<ApiEnvelope<unknown>> | undefined;
  const errors = envelope?.errors ?? [];
  const message = envelope?.message ?? "Something went wrong";
  // AppException 4xx/429/502 errors carry `code` on every entry; Pydantic
  // validation errors carry `field`/`type` instead — see guide §07.1 vs §07.2.
  const code = errors.find((e) => e.code)?.code;
  return new ApiError(message, status, { code, fieldErrors: errors, requestId });
}
