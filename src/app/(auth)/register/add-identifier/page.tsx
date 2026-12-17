"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton } from "@/components/shared/submit-button";
import { useRegisterAddEmail } from "@/hooks/auth/useRegisterAddEmail";
import { isEmail } from "@/lib/validation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

export default function AddEmailPage() {
  const addEmail = useRegisterAddEmail();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string>();
  const apiError = addEmail.error instanceof ApiError ? addEmail.error : null;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email)) {
      setEmailError("Enter a valid email address");
      return;
    }
    setEmailError(undefined);
    addEmail.mutate(email);
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Add your email address</h1>
        <p className="text-sm text-muted-foreground">
          For receipts and updates, and to get back in if you lose your number. We&apos;ll send a code to confirm it.
        </p>
      </div>

      {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField label="Email address" htmlFor="email" error={emailError}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@business.com"
            disabled={addEmail.isPending}
            className="h-12 rounded-xl text-[15px]"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>

        <SubmitButton
          state={addEmail.isPending ? "loading" : "idle"}
          idleLabel="Send code"
          loadingLabel="Sending…"
          className="mt-2"
        />
      </form>
    </div>
  );
}
