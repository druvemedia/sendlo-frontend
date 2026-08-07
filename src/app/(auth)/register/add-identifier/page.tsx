"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { useRegistrationStore } from "@/store/registrationStore";
import { useRegisterAddIdentifier } from "@/hooks/auth/useRegisterAddIdentifier";
import { ApiError } from "@/services/error";
import { applyApiFieldErrors } from "@/lib/formErrors";

const schema = z.object({ value: z.string().min(1, "This field is required") });
type FormValues = z.infer<typeof schema>;

export default function AddIdentifierPage() {
  const pendingChannel = useRegistrationStore((s) => s.pendingChannel);
  const missing: "email" | "phone" = pendingChannel === "email" ? "phone" : "email";
  const addIdentifier = useRegisterAddIdentifier();
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { value: "" } });

  function onSubmit({ value }: FormValues) {
    if (missing === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("value", { message: "Enter a valid email address" });
      return;
    }
    if (missing === "phone") {
      const digits = value.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) {
        setError("value", { message: "Enter a valid phone number" });
        return;
      }
    }
    setSubmitState("loading");
    addIdentifier.mutate(
      { email: missing === "email" ? value : undefined, phone: missing === "phone" ? value : undefined },
      {
        onError: (err) => {
          setSubmitState("idle");
          if (err instanceof ApiError) applyApiFieldErrors(err, setError, { email: "value", phone: "value" });
        },
      }
    );
  }

  const apiError = addIdentifier.error instanceof ApiError ? addIdentifier.error : null;
  const isDuplicate = apiError?.status === 409;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">
          Add your {missing === "email" ? "email address" : "phone number"}
        </h1>
        <p className="text-sm text-muted-foreground">
          One more identifier to secure your account — we&apos;ll send a code to confirm it.
        </p>
      </div>

      {apiError && !isDuplicate && <ErrorBanner message={apiError.message} />}
      {isDuplicate && <ErrorBanner message={`An account already uses this ${missing}.`} />}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField label={missing === "email" ? "Email address" : "Phone number"} htmlFor="value" error={errors.value?.message}>
          <Input
            id="value"
            type={missing === "email" ? "email" : "tel"}
            autoComplete={missing === "email" ? "email" : "tel"}
            placeholder={missing === "email" ? "you@business.com" : "98765 43210"}
            disabled={submitState !== "idle"}
            className="h-12 rounded-xl text-[15px]"
            {...register("value")}
          />
        </FormField>

        <SubmitButton state={submitState} idleLabel="Send code" loadingLabel="Sending…" className="mt-2" />
      </form>
    </div>
  );
}
