"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Input } from "@/components/ui/input";
import { CodeStep } from "@/components/shared/code-step";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { PhoneInput } from "@/components/shared/phone-input";
import { SubmitButton } from "@/components/shared/submit-button";
import {
  useRequestRecoveryCode,
  useRequestRecoveryPhoneCode,
  useVerifyRecoveryCode,
  useVerifyRecoveryPhoneCode,
} from "@/hooks/auth/useRecovery";
import { checkIndianMobile, formatPhone } from "@/lib/phone";
import { isEmail } from "@/lib/validation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

type Step = "email" | "email-code" | "phone" | "phone-code";

/**
 * For an account whose mobile number is missing, unverified or lost: prove the email, then verify the number to sign
 * in with from now on. The recovery token lives only in this component: leaving the page means starting again.
 */
export default function RecoverPage() {
  const router = useRouter();
  const requestEmailCode = useRequestRecoveryCode();
  const verifyEmailCode = useVerifyRecoveryCode();
  const requestPhoneCode = useRequestRecoveryPhoneCode();
  const verifyPhoneCode = useVerifyRecoveryPhoneCode();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  /** The number the code went to (E.164). */
  const [sentTo, setSentTo] = useState("");
  const [token, setToken] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [expired, setExpired] = useState(false);

  /** The 15-minute recovery session ran out: back to the start, and say why. */
  function handleExpiry(error: unknown) {
    if (!(error instanceof ApiError) || error.code !== "RECOVERY_SESSION_INVALID") return;
    setExpired(true);
    setStep("email");
  }

  function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email)) return setFieldError("Enter a valid email address");
    setFieldError(undefined);
    setExpired(false);
    requestEmailCode.mutate(email, { onSuccess: () => setStep("email-code") });
  }

  function submitPhone(e: React.FormEvent) {
    e.preventDefault();
    const { e164, error } = checkIndianMobile(phone);
    setFieldError(error);
    if (!e164) return;
    setSentTo(e164);
    requestPhoneCode.mutate(
      { recovery_token: token, phone: e164 },
      { onSuccess: () => setStep("phone-code"), onError: handleExpiry }
    );
  }

  const heading = {
    email: ["Recover your account", "Enter the email on your account. We'll send it a code."],
    "email-code": ["Check your email", `If ${email} has a Sendlo account, we sent it a 6-digit code.`],
    phone: ["Add your mobile number", "You'll use this number to sign in from now on."],
    "phone-code": ["Enter the code", `We sent a 6-digit code to ${formatPhone(sentTo)}.`],
  }[step];
  const sendError = { email: requestEmailCode.error, phone: requestPhoneCode.error }[step as "email" | "phone"];

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">{heading[0]}</h1>
        <p className="text-sm text-muted-foreground">{heading[1]}</p>
      </div>

      {expired && step === "email" && <ErrorBanner message="That took too long, so we have to start again." />}
      {sendError instanceof ApiError && <ErrorBanner message={getDisplayMessage(sendError)} />}

      {step === "email" && (
        <form onSubmit={submitEmail} className="space-y-4" noValidate>
          <FormField label="Email address" htmlFor="email" error={fieldError}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@business.com"
              disabled={requestEmailCode.isPending}
              className="h-12 rounded-xl text-[15px]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
          <SubmitButton
            state={requestEmailCode.isPending ? "loading" : "idle"}
            idleLabel="Send code"
            loadingLabel="Sending…"
          />
        </form>
      )}

      {step === "email-code" && (
        <CodeStep
          key="email"
          onSubmit={async (code) => {
            const session = await verifyEmailCode.mutateAsync({ email, code });
            setToken(session.recovery_token);
            setStep("phone");
          }}
          onResend={() => requestEmailCode.mutateAsync(email)}
          errorMessage={(error) =>
            error.code === "UNAUTHORIZED" ? "This account can't be recovered right now." : undefined
          }
        />
      )}

      {step === "phone" && (
        <form onSubmit={submitPhone} className="space-y-4" noValidate>
          <FormField label="Mobile number" htmlFor="phone" error={fieldError}>
            <PhoneInput
              id="phone"
              disabled={requestPhoneCode.isPending}
              className="h-12 rounded-xl text-[15px]"
              value={phone}
              onValueChange={setPhone}
            />
          </FormField>
          <SubmitButton
            state={requestPhoneCode.isPending ? "loading" : "idle"}
            idleLabel="Send code"
            loadingLabel="Sending…"
          />
        </form>
      )}

      {step === "phone-code" && (
        <>
          <CodeStep
            key="phone"
            onSubmit={async (code) => {
              try {
                await verifyPhoneCode.mutateAsync({ recovery_token: token, code });
              } catch (error) {
                handleExpiry(error);
                throw error;
              }
              router.push("/dashboard");
            }}
            onResend={() => requestPhoneCode.mutateAsync({ recovery_token: token, phone: sentTo })}
            errorMessage={(error) => {
              if (error.code === "IDENTIFIER_IN_USE") {
                return "This number belongs to another Sendlo account. Use a different number.";
              }
              if (error.code === "UNAUTHORIZED") return "This account can't sign in right now.";
              return undefined;
            }}
          />
          <button
            type="button"
            className="w-full text-center text-sm font-medium text-primary hover:underline"
            onClick={() => setStep("phone")}
          >
            Use a different number
          </button>
        </>
      )}

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to log in
        </Link>
      </p>
    </div>
  );
}
