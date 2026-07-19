// Stable machine-readable codes from the capability gate's 403s — branch on
// these, never on message text. Guide §01 §9.1.
export const CAPABILITY_CODES = {
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  PHONE_NOT_VERIFIED: "PHONE_NOT_VERIFIED",
  PASSWORD_NOT_SET: "PASSWORD_NOT_SET",
  INSTAGRAM_NOT_CONNECTED: "INSTAGRAM_NOT_CONNECTED",
  INSTAGRAM_RECONNECT_REQUIRED: "INSTAGRAM_RECONNECT_REQUIRED",
} as const;

export type CapabilityCode = (typeof CAPABILITY_CODES)[keyof typeof CAPABILITY_CODES];
