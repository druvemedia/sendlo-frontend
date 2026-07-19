"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { OtpInput } from "@/features/auth/components/otp-input";
import { useResetPassword } from "@/hooks/auth/usePasswordReset";
import { ApiError } from "@/lib/api/envelope";

const schema = z
  .object({
    password: z
      .string()
      .min(8, "Must be at least 8 characters")
      .regex(/[a-zA-Z]/, "Must contain at least one letter")
      .regex(/[0-9]/, "Must contain at least one digit"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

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
      <div className="flex flex-col gap-1.5">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10">
          <ShieldCheck className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">Set a new password</h1>
        <p className="text-sm text-muted-foreground">
          Enter the code we sent to{" "}
          {identifier ? <span className="font-medium text-foreground">{identifier}</span> : "you"}, and
          your new password.
        </p>
      </div>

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
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              className="pr-9"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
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
