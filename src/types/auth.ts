export interface User {
  id: string; // UUID
  name: string;
  email: string | null; // null only until an account created from a mobile number adds one
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  google_linked: boolean;
  /** The account still needs a name and a verified email: /welcome. */
  onboarding_required: boolean;
  created_at: string; // ISO 8601
}

export interface Session {
  id: string; // UUID — also the JWT `sid` claim for that device
  device_name: string | null;
  browser: string | null;
  os: string | null;
  login_method: string; // "PHONE_OTP", "GOOGLE", "APPLE"; on older sessions also "EMAIL_PASSWORD", "PHONE_PASSWORD"
  created_at: string;
  last_seen_at: string | null;
  is_current: boolean;
}

// Deliberately a DIFFERENT shape from Session — do not merge these two interfaces.
export interface LoginHistoryEntry {
  browser: string | null;
  os: string | null;
  login_method: string;
  created_at: string;
  last_seen_at: string | null;
  active: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number; // seconds
}

// --- Request input types ---
export interface PhoneStartInput { phone: string }
export interface PhoneVerifyInput { phone: string; code: string; device_id?: string; device_name?: string }
export interface GoogleCallbackInput { code: string; redirect_uri?: string; device_id?: string; device_name?: string }
export interface RecoverySession { recovery_token: string; expires_in: number }
export interface RecoveryPhoneInput { recovery_token: string; phone: string }
export interface RecoveryPhoneVerifyInput { recovery_token: string; code: string; device_id?: string; device_name?: string }
/** Where a code was sent, masked by the backend. */
export interface StepUpChallenge { channel: "phone" | "email"; destination: string }
export interface UpdateProfileInput { name: string }
export interface ChangeEmailStartInput { new_email: string; otp_code?: string }
export interface ChangePhoneStartInput { new_phone: string; otp_code?: string }
export interface VerifyCodeInput { code: string }
