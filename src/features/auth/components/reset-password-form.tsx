"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/shared/password-input";
import { FormField } from "@/components/shared/form-field";
import { OtpInput } from "@/features/auth/components/otp-input";
import { AuthStepHeader } from "@/features/auth/components/auth-step-header";
import { useResetPassword } from "@/hooks/auth/usePasswordReset";
import { ApiError } from "@/lib/api/envelope";
import { passwordWithConfirmSchema } from "@/lib/validation/password";

const schema = passwordWithConfirmSchema;

type Values = z.infer<typeof schema>;

// The real endpoint verifies the code and sets the new password in a single
// call — there's no separate "verify, then get a token" step for a reset (that
// pattern is specific to registration). Guide §01 §5.1.
export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const identifier = searchParams.get("identifier") ?? "";
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const resetPassword = useResetPassword();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    if (code.length !== 6) {
      setCodeError("Enter the 6-digit code.");
      return;
    }
    try {
      await resetPassword.mutateAsync({ identifier, code, new_password: values.password });
      toast.success("Password reset — you can log in now");
      router.push("/login");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setCodeError("Too many incorrect attempts. Request a new code.");
      } else {
        setCodeError("Incorrect or expired code.");
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthStepHeader
        icon={ShieldCheck}
        title="Set a new password"
        description={
          <>
            Enter the code we sent to{" "}
            {identifier ? <span className="font-medium text-foreground">{identifier}</span> : "you"}, and
            your new password.
          </>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Verification code" htmlFor="code" error={codeError ?? undefined}>
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              setCodeError(null);
            }}
            error={!!codeError}
          />
        </FormField>

        <FormField label="New password" htmlFor="password" error={errors.password?.message}>
          <PasswordInput
            id="password"
            visible={showPassword}
            onToggleVisible={() => setShowPassword((s) => !s)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            {...register("password")}
          />
        </FormField>

        <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
          <Input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            placeholder="Re-enter password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
        </FormField>

        <Button type="submit" className="mt-1 h-9" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          Reset password
        </Button>
      </form>
    </div>
  );
}
