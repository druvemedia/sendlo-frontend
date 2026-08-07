"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { GoogleButton } from "@/components/auth/google-button";
import { useRegisterStart } from "@/hooks/auth/useRegisterStart";
import { ApiError } from "@/services/error";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { isEmailLike, identifierError } from "@/lib/validation";

const schema = z.object({
  name: z.string().min(1, "Enter your name").max(255),
  identifier: z.string().min(1, "This field is required"),
});

type FormValues = z.infer<typeof schema>;

export default function RegisterStartPage() {
  const router = useRouter();
  const registerStart = useRegisterStart();
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", identifier: "" },
    mode: "onTouched",
  });

  const identifierValue = watch("identifier");
  const liveIdentifierError = errors.identifier?.message ?? identifierError(identifierValue);
  const channel: "email" | "phone" = isEmailLike(identifierValue) ? "email" : "phone";

  function onSubmit(values: FormValues) {
    const err = identifierError(values.identifier);
    if (err) {
      setError("identifier", { message: err });
      return;
    }
    setSubmitState("loading");
    registerStart.mutate(
      {
        name: values.name,
        email: isEmailLike(values.identifier) ? values.identifier : undefined,
        phone: isEmailLike(values.identifier) ? undefined : values.identifier,
      },
      {
        onSuccess: () => router.push("/register/verify"),
        onError: (err) => {
          setSubmitState("idle");
          if (err instanceof ApiError) applyApiFieldErrors(err, setError, { email: "identifier", phone: "identifier" });
        },
      }
    );
  }

  const apiError = registerStart.error instanceof ApiError ? registerStart.error : null;
  const isDuplicate = apiError?.status === 409;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Create your workspace</h1>
        <p className="text-sm text-muted-foreground">Get started in less than a minute.</p>
      </div>

      {apiError && (
        <ErrorBanner
          message={
            isDuplicate ? (
              <>
                An account with this {channel} already exists.{" "}
                <Link href="/login" className="font-medium underline">
                  Log in instead
                </Link>
              </>
            ) : (
              apiError.message
            )
          }
        />
      )}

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

        <FormField label="Email or phone number" htmlFor="identifier" error={liveIdentifierError}>
          <Input
            id="identifier"
            placeholder="Email or phone number"
            disabled={submitState !== "idle"}
            className="h-12 rounded-xl text-[15px]"
            {...register("identifier")}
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
