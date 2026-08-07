import { ApiError } from "@/services/error";

const CODE_MESSAGES: Record<string, string> = {
  EMAIL_NOT_VERIFIED: "Please verify your email address.",
  PHONE_NOT_VERIFIED: "Please verify your phone number.",
  PASSWORD_NOT_SET: "Please set a password or link a Google account.",
  INSTAGRAM_NOT_CONNECTED: "Please connect your Instagram account first.",
  INSTAGRAM_RECONNECT_REQUIRED: "Your Instagram connection has expired. Please reconnect.",
  UNAUTHORIZED: "Invalid credentials.",
  NOT_FOUND: "We couldn't find that.",
  CONFLICT: "This already exists or was changed elsewhere.",
  RATE_LIMITED: "Too many attempts. Please try again later.",
  EXTERNAL_SERVICE_ERROR: "A connected service is temporarily unavailable. Please try again.",
};

/** Centralized error copy — never inline a raw `error.message` in a component. */
export function getDisplayMessage(error: ApiError): string {
  if (error.code) return CODE_MESSAGES[error.code] ?? error.message;
  if (error.errors.length > 0) return error.errors[0].message;
  return "Something went wrong. Please try again.";
}
