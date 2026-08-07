"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/shared/otp-input";
import { ErrorBanner } from "@/components/shared/error-banner";
import { useRegistrationStore } from "@/store/registrationStore";
import { useRegisterVerifyOtp } from "@/hooks/auth/useRegisterVerifyOtp";
import { useRegisterResendOtp } from "@/hooks/auth/useRegisterResendOtp";
import { useCountdown } from "@/hooks/useCountdown";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const RESEND_COOLDOWN_SECONDS = 60;

export default function RegisterVerifyPage() {
  const router = useRouter();
  const pendingChannel = useRegistrationStore((s) => s.pendingChannel);
  const pendingValue = useRegistrationStore((s) => s.pendingValue);
  const reset = useRegistrationStore((s) => s.reset);

  const verifyOtp = useRegisterVerifyOtp();
  const resendOtp = useRegisterResendOtp();
  const cooldown = useCountdown();
  const [code, setCode] = useState("");
  const [locked, setLocked] = useState(false);

  const apiError = verifyOtp.error instanceof ApiError ? verifyOtp.error : null;

  useEffect(() => {
    if (apiError?.status === 404) {
      toast.error("That registration session expired. Let's start again.");
      reset();
      router.replace("/register");
    }
    if (apiError?.status === 429) setLocked(true);
  }, [apiError, reset, router]);

  function handleComplete(value: string) {
    if (!pendingChannel) return;
    verifyOtp.mutate(
      { channel: pendingChannel, code: value },
      {
        onError: () => setCode(""), // only the code field clears/refocuses on a wrong-code error
      }
    );
  }

  function handleResend() {
    if (!pendingChannel) return;
    resendOtp.mutate(pendingChannel, {
      onSuccess: () => {
        toast.success(`Code sent to ${pendingValue}`);
        cooldown.start(RESEND_COOLDOWN_SECONDS);
        setLocked(false);
        setCode("");
      },
    });
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Verify your {pendingChannel}</h1>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code we sent to <span className="font-medium text-foreground">{pendingValue}</span>.
        </p>
      </div>

      {apiError && apiError.status !== 404 && (
        <ErrorBanner
          message={
            locked
              ? "Too many incorrect attempts. Request a new code to keep trying."
              : getDisplayMessage(apiError)
          }
        />
      )}

      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={handleComplete}
        disabled={verifyOtp.isPending || locked}
        error={Boolean(apiError) && apiError?.status !== 404}
      />

      <Button
        type="button"
        variant="outline"
        className="h-12 w-full rounded-xl text-[15px]"
        disabled={cooldown.isActive || resendOtp.isPending}
        onClick={handleResend}
      >
        {cooldown.isActive ? `Resend code in 0:${String(cooldown.remaining).padStart(2, "0")}` : "Resend code"}
      </Button>
    </div>
  );
}
