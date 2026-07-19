// Shapes mirror the real backend exactly — see backend integration guide
// §03 Data Models. There is no workspace/team/role/plan concept anywhere in
// auth-service; this backend has exactly one account type.

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  google_linked: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
}

export type RegistrationNextStep = "verify_otp" | "add_missing_identifier" | "set_password";

export interface RegistrationStepResponse {
  registration_id: string;
  next_step: RegistrationNextStep;
}

export type IdentifierChannel = "email" | "phone";

export type LoginMethod = "EMAIL_PASSWORD" | "PHONE_PASSWORD" | "GOOGLE";

export interface Session {
  id: string;
  device_name: string | null;
  browser: string | null;
  os: string | null;
  login_method: LoginMethod;
  created_at: string;
  last_seen_at: string | null;
  is_current: boolean;
}

export interface LoginHistoryEntry {
  browser: string | null;
  os: string | null;
  login_method: string;
  created_at: string;
  last_seen_at: string | null;
  active: boolean;
}
