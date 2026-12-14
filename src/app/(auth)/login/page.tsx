"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { GoogleButton } from "@/components/auth/google-button";
import { useLogin } from "@/hooks/auth/useLogin";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { getDeviceId } from "@/lib/deviceId";
import { useDeletionInfo } from "@/hooks/auth/useAccountDeletion";

const schema = z.object({
  identifier: z.string().min(1, "Enter your email or phone number"),
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const login = useLogin();
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: "", password: "", remember: true },
  });

  function onSubmit(values: FormValues) {
    setSubmitState("loading");
    login.mutate(
      { ...values, device_id: getDeviceId() },
      {
        onSuccess: () => {
          setSubmitState("success");
          setTimeout(() => router.push("/dashboard"), 550);
        },
        onError: () => setSubmitState("idle"),
      }
    );
  }

  const apiError = login.error instanceof ApiError ? login.error : null;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Welcome back 👋</h1>
        <p className="text-sm text-muted-foreground">Sign in to continue managing your customers.</p>
      </div>

      {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}
      {apiError?.status === 401 && <DeletionRequestHint />}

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

        <FormField
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          action={
            <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="••••••••"
            disabled={submitState !== "idle"}
            {...register("password")}
          />
        </FormField>

        <Controller
          name="remember"
          control={control}
          render={({ field }) => (
            <label className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
              <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              Remember me
            </label>
          )}
        />

        <SubmitButton state={submitState} idleLabel="Continue" loadingLabel="Signing you in…" className="mt-2" />
      </form>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <GoogleButton label="Continue with Google" onSuccess={() => router.push("/dashboard")} />

      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create one
        </Link>
      </p>
    </div>
  );
}

/**
 * Account deletion (V1.1): a user with an open deletion request can't sign in, and the backend keeps that 401
 * generic on purpose. Only after a 401, and only while the deletion feature is live (its public wording loads),
 * point to where the request can be checked or cancelled.
 */
function DeletionRequestHint() {
  const info = useDeletionInfo();
  if (!info.isSuccess) return null;
  return (
    <p className="-mt-4 text-xs text-muted-foreground">
      Asked to delete your account?{" "}
      <Link href="/account-deletion" className="font-medium text-primary hover:underline">
        Check or cancel the request
      </Link>
    </p>
  );
}
