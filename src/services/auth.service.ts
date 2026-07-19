import { authApiClient } from "@/lib/api/auth-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type {
  IdentifierChannel,
  LoginHistoryEntry,
  RegistrationStepResponse,
  Session,
  TokenResponse,
  User,
} from "@/types/auth";

interface DeviceInfo {
  device_id?: string;
  device_name?: string;
}

// One-to-one mirror of auth-service's /api/v1/auth/* routes — see backend
// integration guide §02 API Reference "auth-service". No mock branch: auth is
// a fully-specified backend feature, so this always calls the real service.
export const authService = {
  // --- Registration (OTP-first, dual-identifier — guide §01 §2) ---
  async registerStart(payload: { name: string; email?: string; phone?: string }) {
    const { data } = await authApiClient.post<ApiEnvelope<RegistrationStepResponse>>(
      "/auth/register/start",
      payload
    );
    return unwrap(data);
  },

  async registerResendOtp(payload: { registration_id: string; channel: IdentifierChannel }) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/register/resend-otp", payload);
    return unwrap(data);
  },

  async registerVerifyOtp(payload: { registration_id: string; channel: IdentifierChannel; code: string }) {
    const { data } = await authApiClient.post<ApiEnvelope<RegistrationStepResponse>>(
      "/auth/register/verify-otp",
      payload
    );
    return unwrap(data);
  },

  async registerAddIdentifier(payload: { registration_id: string; email?: string; phone?: string }) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/register/add-identifier", payload);
    return unwrap(data);
  },

  async registerSetPassword(payload: {
    registration_id: string;
    password: string;
    device_id?: string;
    device_name?: string;
  }) {
    const { data } = await authApiClient.post<ApiEnvelope<TokenResponse>>(
      "/auth/register/set-password",
      payload
    );
    return unwrap(data);
  },

  // --- Login ---
  async login(payload: { identifier: string; password: string } & DeviceInfo) {
    const { data } = await authApiClient.post<ApiEnvelope<TokenResponse>>("/auth/login", payload);
    return unwrap(data);
  },

  async googleCallback(payload: { code: string; redirect_uri?: string } & DeviceInfo) {
    const { data } = await authApiClient.post<ApiEnvelope<TokenResponse>>("/auth/google/callback", payload);
    return unwrap(data);
  },

  async googleUnlink() {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/google/unlink");
    return unwrap(data);
  },

  // --- Password reset (unauthenticated) / change (authenticated) ---
  async forgotPassword(identifier: string) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/password/forgot", { identifier });
    return unwrap(data);
  },

  async resetPassword(payload: { identifier: string; code: string; new_password: string }) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/password/reset", payload);
    return unwrap(data);
  },

  async changePassword(payload: { current_password: string; new_password: string }) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/password/change", payload);
    return unwrap(data);
  },

  // --- Email / phone change ---
  async changeEmailStart(new_email: string) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/email/change/start", { new_email });
    return unwrap(data);
  },
  async changeEmailVerify(code: string) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/email/change/verify", { code });
    return unwrap(data);
  },
  async changePhoneStart(new_phone: string) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/phone/change/start", { new_phone });
    return unwrap(data);
  },
  async changePhoneVerify(code: string) {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/phone/change/verify", { code });
    return unwrap(data);
  },

  // --- Sessions / login history / profile ---
  async me() {
    const { data } = await authApiClient.get<ApiEnvelope<User>>("/auth/me");
    return unwrap(data);
  },
  async sessions() {
    const { data } = await authApiClient.get<ApiEnvelope<Session[]>>("/auth/sessions");
    return unwrap(data);
  },
  async revokeAllSessions() {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/sessions/revoke-all");
    return unwrap(data);
  },
  async loginHistory() {
    const { data } = await authApiClient.get<ApiEnvelope<LoginHistoryEntry[]>>("/auth/login-history");
    return unwrap(data);
  },

  // --- Refresh / logout ---
  async refresh(refresh_token: string) {
    const { data } = await authApiClient.post<ApiEnvelope<TokenResponse>>("/auth/refresh", { refresh_token });
    return unwrap(data);
  },
  async logout() {
    const { data } = await authApiClient.post<ApiEnvelope<null>>("/auth/logout");
    return unwrap(data);
  },
};
