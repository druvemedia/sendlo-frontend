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

  updateProfile: (input: UpdateProfileInput) => apiRequest<User>(BASE, "/auth/me", { method: "PATCH", body: input }),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<User>(BASE, "/auth/me/avatar", { method: "POST", body: formData });
  },

  deleteAvatar: () => apiRequest<User>(BASE, "/auth/me/avatar", { method: "DELETE" }),
};
