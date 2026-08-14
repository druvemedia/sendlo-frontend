import { ApiErrorDetail } from "@/types/envelope";

const CAPABILITY_CODES = [
  "EMAIL_NOT_VERIFIED",
  "PHONE_NOT_VERIFIED",
  "PASSWORD_NOT_SET",
  "INSTAGRAM_NOT_CONNECTED",
  "INSTAGRAM_RECONNECT_REQUIRED",
];

export class ApiError extends Error {
  readonly status: number;
  readonly errors: ApiErrorDetail[];
  readonly requestId: string | null;

  constructor(status: number, message: string, errors: ApiErrorDetail[], requestId: string | null) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.requestId = requestId;
  }

  /** The machine-readable code from an AppException-style error, if present. */
  get code(): string | undefined {
    return this.errors[0]?.code;
  }

  /** True for the five capability-gate 403 codes — see docs §01 §9. */
  get isCapabilityError(): boolean {
    return this.status === 403 && CAPABILITY_CODES.includes(this.code ?? "");
  }

  /** True for any refresh/session-terminal failure that must trigger a hard logout. */
  get isSessionTerminal(): boolean {
    return this.status === 401;
  }

  /** True for a plan-limit-exceeded 403 (usage-service enforcement). This shape has no `code` — the
   * caller must check `errors[0].message === "limit_exceeded"` instead, per
   * docs/frontend-integration/10-usage-service.md § "When a limit is hit". */
  get isUsageLimitError(): boolean {
    return this.status === 403 && this.errors[0]?.message === "limit_exceeded";
  }
}
