"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { useRegisterSetPassword } from "@/hooks/auth/useRegistration";
import { useRequireRegistration } from "@/hooks/auth/useRequireRegistration";

// Password policy mirrored client-side for instant feedback — server's
// errors[] remains the actual gate. Guide §01 §10: min 8 chars, ≥1 letter,
// ≥1 digit, no complexity/uppercase requirement.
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
      <div className="flex flex-col gap-1.5">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10">
          <ShieldCheck className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">Set your password</h1>
        <p className="text-sm text-muted-foreground">
          Both identifiers are verified — last step. At least 8 characters, with a letter and a digit.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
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
          Create account
        </Button>
      </form>
    </div>
  );
}
