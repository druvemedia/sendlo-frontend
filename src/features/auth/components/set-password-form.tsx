"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/shared/password-input";
import { FormField } from "@/components/shared/form-field";
import { AuthStepHeader } from "@/features/auth/components/auth-step-header";
import { useRegisterSetPassword } from "@/hooks/auth/useRegistration";
import { useRequireRegistration } from "@/hooks/auth/useRequireRegistration";
import { passwordWithConfirmSchema } from "@/lib/validation/password";

const schema = passwordWithConfirmSchema;

type Values = z.infer<typeof schema>;

// Final step ("set_password") — creates auth.users and logs in, in one call.
// Guide §01 §2.2.
export function SetPasswordForm() {
  const router = useRouter();
  const registrationId = useRequireRegistration();
  const setPassword = useRegisterSetPassword();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    if (!registrationId) return;
    try {
      await setPassword.mutateAsync({ registration_id: registrationId, password: values.password });
      toast.success("Account created — welcome to Sendlo!");
      router.push("/dashboard");
    } catch {
      toast.error("Couldn't create your account. Try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthStepHeader
        icon={ShieldCheck}
        title="Set your password"
        description="Both identifiers are verified — last step. At least 8 characters, with a letter and a digit."
      />

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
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
          Create account
        </Button>
      </form>
    </div>
  );
}
