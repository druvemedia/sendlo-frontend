"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { useForgotPassword } from "@/hooks/auth/useForgotPassword";

const schema = z.object({ identifier: z.string().min(1, "Enter your email or phone number") });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const forgotPassword = useForgotPassword();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { identifier: "" } });

  function onSubmit({ identifier }: FormValues) {
    setSubmitState("loading");
    // Always succeeds regardless of whether the account exists (docs §5.1) — never branch UI on it.
    forgotPassword.mutate(
      { identifier },
      {
        onSuccess: () => {
          setSubmitState("idle");
          setSentTo(identifier);
        },
        onError: () => setSubmitState("idle"),
      }
    );
  }

  if (sentTo) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent text-primary">
          <MailCheck className="size-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[22px] font-semibold tracking-tight text-balance">Check {sentTo}</h1>
          <p className="text-sm text-muted-foreground">
            If an account exists, we sent a verification code to reset the password.
          </p>
        </div>
        <Button
          className="h-12 w-full rounded-xl text-[15px]"
          onClick={() => router.push(`/reset-password?identifier=${encodeURIComponent(sentTo)}`)}
        >
          Enter code
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Reset your password</h1>
        <p className="text-sm text-muted-foreground">Enter the email or phone number on your account.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label="Email or phone number" htmlFor="identifier" error={errors.identifier?.message}>
          <Input
            id="identifier"
            autoComplete="username"
            placeholder="Enter your email or phone number"
            disabled={submitState !== "idle"}
            className="h-12 rounded-xl text-[15px]"
            {...register("identifier")}
          />
        </FormField>

        <SubmitButton state={submitState} idleLabel="Send code" loadingLabel="Sending…" className="mt-2" />
      </form>

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
