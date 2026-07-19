// The automation-service capability gate's machine-readable 403 error codes —
// see backend integration guide §01 Authentication §9. Branch UI on these, never
// on the human-readable `message` text.
export const CAPABILITY_CODES = {
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  PHONE_NOT_VERIFIED: "PHONE_NOT_VERIFIED",
  PASSWORD_NOT_SET: "PASSWORD_NOT_SET",
  INSTAGRAM_NOT_CONNECTED: "INSTAGRAM_NOT_CONNECTED",
  INSTAGRAM_RECONNECT_REQUIRED: "INSTAGRAM_RECONNECT_REQUIRED",
} as const;

export type CapabilityCode = (typeof CAPABILITY_CODES)[keyof typeof CAPABILITY_CODES];

export function isCapabilityCode(code: string | undefined): code is CapabilityCode {
  return !!code && code in CAPABILITY_CODES;
}
