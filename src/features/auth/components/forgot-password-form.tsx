"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { AuthStepHeader } from "@/features/auth/components/auth-step-header";
import { useForgotPassword } from "@/hooks/auth/usePasswordReset";
import { ApiError } from "@/lib/api/envelope";

const schema = z.object({ identifier: z.string().min(1, "Enter your email or phone number") });
type Values = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const router = useRouter();
  const forgotPassword = useForgotPassword();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    try {
      // Always 200 regardless of whether the account exists — no-enumeration
      // by design; the only real failure is a rate limit. Guide §01 §5.1.
      await forgotPassword.mutateAsync(values.identifier);
      toast.success("If an account exists, a verification code was sent");
      router.push(`/reset-password?identifier=${encodeURIComponent(values.identifier)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        toast.error("Too many requests. Please wait before trying again.");
        return;
      }
      toast.error("Something went wrong. Try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link href="/login" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Back to login
      </Link>

      <AuthStepHeader
        icon={MailCheck}
        title="Forgot your password?"
        description="Enter your email or phone and we'll send you a code to reset it."
      />

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Email or phone" htmlFor="identifier" error={errors.identifier?.message}>
          <Input
            id="identifier"
            placeholder="you@example.com or phone number"
            autoComplete="username"
            {...register("identifier")}
          />
        </FormField>

        <Button type="submit" className="mt-1 h-9" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          Send reset code
        </Button>
      </form>
    </div>
  );
}
