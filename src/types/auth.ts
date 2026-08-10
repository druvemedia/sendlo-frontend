export interface User {
  id: string; // UUID
  name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  google_linked: boolean;
  created_at: string; // ISO 8601
}
// NOTE: there is no `has_password`/`has_credential` field here — see docs §9.7.

export interface Session {
  id: string; // UUID — also the JWT `sid` claim for that device
  device_name: string | null;
  browser: string | null;
  os: string | null;
  login_method: "EMAIL_PASSWORD" | "PHONE_PASSWORD" | "GOOGLE";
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

export interface RegistrationStep {
  registration_id: string; // opaque — never parse
  next_step: "verify_otp" | "add_missing_identifier" | "set_password";
}

// --- Request input types ---
export interface RegisterStartInput { name: string; email?: string; phone?: string }
export interface RegisterResendOtpInput { registration_id: string; channel: "email" | "phone" }
export interface RegisterVerifyOtpInput { registration_id: string; channel: "email" | "phone"; code: string }
export interface RegisterAddIdentifierInput { registration_id: string; email?: string; phone?: string }
export interface RegisterSetPasswordInput {
  registration_id: string;
  password: string;
  device_id?: string;
  device_name?: string;
}
export interface LoginInput { identifier: string; password: string; device_id?: string; device_name?: string }
export interface GoogleCallbackInput { code: string; redirect_uri?: string; device_id?: string; device_name?: string }
export interface ForgotPasswordInput { identifier: string }
export interface ResetPasswordInput { identifier: string; code: string; new_password: string }
export interface UpdateProfileInput { name: string }
export interface ChangePasswordInput { current_password: string; new_password: string }
export interface ChangeEmailStartInput { new_email: string }
export interface ChangePhoneStartInput { new_phone: string }
export interface VerifyCodeInput { code: string }
