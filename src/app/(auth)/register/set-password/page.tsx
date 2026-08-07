"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { PasswordStrength } from "@/components/shared/password-strength";
import { PasswordMatchHint } from "@/components/shared/password-match-hint";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { RegisterSuccessTransition } from "@/components/auth/register-success-transition";
import { useRegisterSetPassword } from "@/hooks/auth/useRegisterSetPassword";
import { useRegistrationStore } from "@/store/registrationStore";
import { passwordErrors } from "@/lib/validation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const schema = z
  .object({ password: z.string(), confirmPassword: z.string() })
  .superRefine((data, ctx) => {
    const errs = passwordErrors(data.password);
    if (errs.length > 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: errs[0] });
    if (data.confirmPassword !== data.password) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: "Passwords don't match" });
    }
  });

type FormValues = z.infer<typeof schema>;

export default function SetPasswordPage() {
  const router = useRouter();
  const setPassword = useRegisterSetPassword();
  const resetRegistration = useRegistrationStore((s) => s.reset);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [succeeded, setSucceeded] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: "", confirmPassword: "" } });

  const password = watch("password");
  const confirmPassword = watch("confirmPassword");

  function onSubmit({ password }: FormValues) {
    setSubmitState("loading");
    setPassword.mutate(
      { password },
      {
        onSuccess: () => setSucceeded(true),
        onError: () => setSubmitState("idle"),
      }
    );
  }

  if (succeeded) {
    return (
      <RegisterSuccessTransition
        onDone={() => {
          router.push("/dashboard");
          resetRegistration();
        }}
      />
    );
  }

  const apiError = setPassword.error instanceof ApiError ? setPassword.error : null;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Create a password</h1>
        <p className="text-sm text-muted-foreground">You&apos;re verified — last step before your workspace.</p>
      </div>

      {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="••••••••"
            disabled={submitState !== "idle"}
            {...register("password")}
          />
          <PasswordStrength password={password} />
        </FormField>

        <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            placeholder="••••••••"
            disabled={submitState !== "idle"}
            {...register("confirmPassword")}
          />
          <PasswordMatchHint password={password} confirm={confirmPassword} />
        </FormField>

        <SubmitButton state={submitState} idleLabel="Create Workspace" loadingLabel="Creating your workspace…" className="mt-2" />
      </form>
    </div>
  );
}
