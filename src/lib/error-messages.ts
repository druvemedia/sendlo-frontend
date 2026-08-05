import { ApiError } from "@/lib/api/envelope";
import { CAPABILITY_CODES } from "@/constants/capabilityCodes";

// Single place every ApiError is turned into user-facing copy — guide §10.3,
// §19.7 ("never inline a raw error.message string in a component").
const CODE_MESSAGES: Record<string, string> = {
  [CAPABILITY_CODES.EMAIL_NOT_VERIFIED]: "Please verify your email address.",
  [CAPABILITY_CODES.PHONE_NOT_VERIFIED]: "Please verify your phone number.",
  [CAPABILITY_CODES.PASSWORD_NOT_SET]: "Please set a password or link a Google account.",
  [CAPABILITY_CODES.INSTAGRAM_NOT_CONNECTED]: "Please connect your Instagram account first.",
  [CAPABILITY_CODES.INSTAGRAM_RECONNECT_REQUIRED]: "Your Instagram connection has expired. Please reconnect.",
  UNAUTHORIZED: "Invalid credentials.",
  NOT_FOUND: "We couldn't find that.",
  CONFLICT: "This already exists or was changed elsewhere.",
  RATE_LIMITED: "Too many attempts. Please try again later.",
  EXTERNAL_SERVICE_ERROR: "A connected service is temporarily unavailable. Please try again.",
};

export function getDisplayMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code && CODE_MESSAGES[error.code]) return CODE_MESSAGES[error.code];
    if (error.fieldErrors.length > 0) return error.fieldErrors[0].message;
    return error.message || "Something went wrong. Please try again.";
  }
  return "Something went wrong. Please try again.";
}

const CAPABILITY_CODE_SET: Set<string> = new Set(Object.values(CAPABILITY_CODES));

// True for the five capability-gate 403 codes — guide §4.11/§8.2.
export function isCapabilityError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 403 && !!error.code && CAPABILITY_CODE_SET.has(error.code);
}

// Where the capability gate should route the user for each code — guide §10.2.
export function capabilityErrorRoute(code: string | undefined): string {
  switch (code) {
    case CAPABILITY_CODES.EMAIL_NOT_VERIFIED:
    case CAPABILITY_CODES.PHONE_NOT_VERIFIED:
    case CAPABILITY_CODES.PASSWORD_NOT_SET:
      return "/dashboard/settings";
    case CAPABILITY_CODES.INSTAGRAM_NOT_CONNECTED:
    case CAPABILITY_CODES.INSTAGRAM_RECONNECT_REQUIRED:
      return "/dashboard/instagram-accounts";
    default:
      return "/dashboard";
  }
}
