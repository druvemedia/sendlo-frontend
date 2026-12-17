"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { PhoneInput } from "@/components/shared/phone-input";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { GoogleButton } from "@/components/auth/google-button";
import { useRegisterStart } from "@/hooks/auth/useRegisterStart";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { checkIndianMobile } from "@/lib/phone";

const schema = z.object({
  name: z.string().min(1, "Enter your name").max(255),
  phone: z.string().transform((value, ctx) => {
    const { e164, error } = checkIndianMobile(value);
    if (e164) return e164;
    ctx.addIssue({ code: "custom", message: error });
    return z.NEVER;
  }),
});

type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

export default function RegisterStartPage() {
  const router = useRouter();
  const registerStart = useRegisterStart();
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", phone: "" },
    mode: "onTouched",
  });

  function onSubmit(values: FormValues) {
    setSubmitState("loading");
    registerStart.mutate(values, {
      onSuccess: () => router.push("/register/verify"),
      onError: (err) => {
        setSubmitState("idle");
        if (err instanceof ApiError) applyApiFieldErrors(err, setError);
      },
    });
  }

  const apiError = registerStart.error instanceof ApiError ? registerStart.error : null;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Create your workspace</h1>
        <p className="text-sm text-muted-foreground">Get started in less than a minute.</p>
      </div>

      {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label="Name" htmlFor="name" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            placeholder="Enter your name"
            disabled={submitState !== "idle"}
            className="h-12 rounded-xl text-[15px]"
            {...register("name")}
          />
        </FormField>

        <FormField
          label="Mobile number"
          htmlFor="phone"
          error={errors.phone?.message}
          hint="We'll text you a code. You sign in with this number."
        >
          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, ...field } }) => (
              <PhoneInput
                id="phone"
                className="h-12 rounded-xl text-[15px]"
                {...field}
                onValueChange={onChange}
                disabled={submitState !== "idle"}
              />
            )}
          />
        </FormField>

        <SubmitButton state={submitState} idleLabel="Continue" loadingLabel="Sending code…" className="mt-2" />
      </form>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <GoogleButton label="Sign up with Google" onSuccess={() => router.push("/dashboard")} />

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
