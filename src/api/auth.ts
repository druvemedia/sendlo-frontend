import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  User,
  Session,
  LoginHistoryEntry,
  TokenResponse,
  RegistrationStep,
  RegisterStartInput,
  RegisterResendOtpInput,
  RegisterVerifyOtpInput,
  RegisterAddIdentifierInput,
  RegisterSetPasswordInput,
  LoginInput,
  GoogleCallbackInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  ChangePasswordInput,
  ChangeEmailStartInput,
  ChangePhoneStartInput,
  VerifyCodeInput,
  UpdateProfileInput,
} from "@/types/auth";
import type { DeletionInfo, DeletionRequestView, InAppDeletionInput } from "@/types/accountDeletion";

const BASE = env.authApiUrl;

export const auth = {
  registerStart: (input: RegisterStartInput) =>
    apiRequest<RegistrationStep>(BASE, "/auth/register/start", { method: "POST", body: input, auth: false }),

  registerResendOtp: (input: RegisterResendOtpInput) =>
    apiRequest<null>(BASE, "/auth/register/resend-otp", { method: "POST", body: input, auth: false }),

  registerVerifyOtp: (input: RegisterVerifyOtpInput) =>
    apiRequest<RegistrationStep>(BASE, "/auth/register/verify-otp", { method: "POST", body: input, auth: false }),

  registerAddIdentifier: (input: RegisterAddIdentifierInput) =>
    apiRequest<null>(BASE, "/auth/register/add-identifier", { method: "POST", body: input, auth: false }),

  registerSetPassword: (input: RegisterSetPasswordInput) =>
    apiRequest<TokenResponse>(BASE, "/auth/register/set-password", { method: "POST", body: input, auth: false }),

  login: (input: LoginInput) =>
    apiRequest<TokenResponse>(BASE, "/auth/login", { method: "POST", body: input, auth: false }),

  googleCallback: (input: GoogleCallbackInput) =>
    apiRequest<TokenResponse>(BASE, "/auth/google/callback", { method: "POST", body: input, auth: false }),

  googleUnlink: () => apiRequest<null>(BASE, "/auth/google/unlink", { method: "POST" }),

  forgotPassword: (input: ForgotPasswordInput) =>
    apiRequest<null>(BASE, "/auth/password/forgot", { method: "POST", body: input, auth: false }),

  resetPassword: (input: ResetPasswordInput) =>
    apiRequest<null>(BASE, "/auth/password/reset", { method: "POST", body: input, auth: false }),

  changePassword: (input: ChangePasswordInput) =>
    apiRequest<null>(BASE, "/auth/password/change", { method: "POST", body: input }),

  changeEmailStart: (input: ChangeEmailStartInput) =>
    apiRequest<null>(BASE, "/auth/email/change/start", { method: "POST", body: input }),

  changeEmailVerify: (input: VerifyCodeInput) =>
    apiRequest<null>(BASE, "/auth/email/change/verify", { method: "POST", body: input }),

  changePhoneStart: (input: ChangePhoneStartInput) =>
    apiRequest<null>(BASE, "/auth/phone/change/start", { method: "POST", body: input }),

  changePhoneVerify: (input: VerifyCodeInput) =>
    apiRequest<null>(BASE, "/auth/phone/change/verify", { method: "POST", body: input }),

  getSessions: () => apiRequest<Session[]>(BASE, "/auth/sessions"),

  revokeAllSessions: () => apiRequest<null>(BASE, "/auth/sessions/revoke-all", { method: "POST" }),

  getLoginHistory: () => apiRequest<LoginHistoryEntry[]>(BASE, "/auth/login-history"),

  logout: () => apiRequest<null>(BASE, "/auth/logout", { method: "POST" }),

  getMe: () => apiRequest<User>(BASE, "/auth/me"),

  /* ---------------------------------------------- Account deletion (V1.1, ACCOUNT_DELETION_ENABLED) */
  // Every route below answers 404 while the feature is off: treat that as "not available", never as an error.

  /** Public, no session: the approved wording (summary, timeline, billing, per-category outcome). */
  getDeletionInfo: () =>
    apiRequest<DeletionInfo>(BASE, "/auth/public/deletion-request/info", { auth: false }),

  /** 202: emails a deletion-scoped code to the account email — re-verification for accounts without a password. */
  requestDeletionOtp: () => apiRequest<null>(BASE, "/auth/me/deletion-request/otp", { method: "POST" }),

  /**
   * 202 creates the request, 200 returns the one already open. EVERY session is revoked on creation, so the caller
   * must drop its tokens locally and never refresh afterwards. 401 = wrong password/code (not an expired session,
   * hence no silent refresh + resend); 422 = neither credential sent; 429 = rate-limited.
   */
  createDeletionRequest: (input: InAppDeletionInput) =>
    apiRequest<DeletionRequestView>(BASE, "/auth/me/deletion-request", {
      method: "POST",
      body: input,
      reauthOn401: false,
    }),

  updateProfile: (input: UpdateProfileInput) => apiRequest<User>(BASE, "/auth/me", { method: "PATCH", body: input }),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<User>(BASE, "/auth/me/avatar", { method: "POST", body: formData });
  },

  deleteAvatar: () => apiRequest<User>(BASE, "/auth/me/avatar", { method: "DELETE" }),
};
