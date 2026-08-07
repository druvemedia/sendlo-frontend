"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { OtpInput } from "@/components/shared/otp-input";
import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { PasswordStrength } from "@/components/shared/password-strength";
import { PasswordMatchHint } from "@/components/shared/password-match-hint";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { useResetPassword } from "@/hooks/auth/useResetPassword";
import { passwordErrors } from "@/lib/validation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const identifier = searchParams.get("identifier") ?? "";
  const resetPassword = useResetPassword();

  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const apiError = resetPassword.error instanceof ApiError ? resetPassword.error : null;
  const pwdErrors = passwordErrors(password);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (code.length !== 6) {
      setFormError("Enter the 6-digit code");
      return;
    }
    if (pwdErrors.length > 0) {
      setFormError(pwdErrors[0]);
      return;
    }
    if (password !== confirmPassword) {
      setFormError("Passwords don't match");
      return;
    }
    setSubmitState("loading");
    resetPassword.mutate(
      { identifier, code, new_password: password },
      {
        onSuccess: () => {
          setSubmitState("success");
          toast.success("Password reset. Please log in.");
          setTimeout(() => router.push("/login"), 550);
        },
        onError: () => {
          setSubmitState("idle");
          setCode("");
        },
      }
    );
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Enter your new password</h1>
        <p className="text-sm text-muted-foreground">
          Use the code sent to <span className="font-medium text-foreground">{identifier || "your account"}</span>.
        </p>
      </div>

      {(apiError || formError) && <ErrorBanner message={formError ?? getDisplayMessage(apiError!)} />}

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormField label="Verification code" htmlFor="code">
          <OtpInput value={code} onChange={setCode} disabled={submitState !== "idle"} error={Boolean(apiError)} />
        </FormField>

        <FormField label="New password" htmlFor="new-password">
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            placeholder="••••••••"
            disabled={submitState !== "idle"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PasswordStrength password={password} />
        </FormField>

        <FormField label="Confirm new password" htmlFor="confirm-new-password">
          <PasswordInput
            id="confirm-new-password"
            autoComplete="new-password"
            placeholder="••••••••"
            disabled={submitState !== "idle"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <PasswordMatchHint password={password} confirm={confirmPassword} />
        </FormField>

        <SubmitButton state={submitState} idleLabel="Reset password" loadingLabel="Resetting…" />
      </form>

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
