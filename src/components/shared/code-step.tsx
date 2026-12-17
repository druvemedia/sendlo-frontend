"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { OtpInput } from "@/components/shared/otp-input";
import { useCountdown } from "@/hooks/useCountdown";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const RESEND_COOLDOWN_SECONDS = 60;
/** The code is spent: only a new one helps. */
const DEAD_CODE = ["OTP_EXPIRED", "OTP_ATTEMPTS_EXCEEDED"];

interface CodeStepProps {
  /** Rejecting with an ApiError shows its message and clears the code. */
  onSubmit: (code: string) => Promise<unknown>;
  onResend: () => Promise<unknown>;
  /** Overrides the message for an error this step can't explain well by itself. */
  errorMessage?: (error: ApiError) => React.ReactNode | undefined;
}

/** Entering a code that was just sent: submit on the 6th digit, resend after the cooldown. */
export function CodeStep({ onSubmit, onResend, errorMessage }: CodeStepProps) {
  const cooldown = useCountdown();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const locked = DEAD_CODE.includes(error?.code ?? "");

  useEffect(() => {
    cooldown.start(RESEND_COOLDOWN_SECONDS);
    // Once, for the code that brought the user here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, "Unexpected error", [], null));
      return false;
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && <ErrorBanner message={errorMessage?.(error) ?? getDisplayMessage(error)} />}
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={(value) => void run(() => onSubmit(value))}
        disabled={busy || locked}
        error={Boolean(error)}
      />
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full rounded-xl"
        disabled={busy || (cooldown.isActive && !locked)}
        onClick={async () => {
          if (await run(onResend)) cooldown.start(RESEND_COOLDOWN_SECONDS);
        }}
      >
        {cooldown.isActive && !locked
          ? `Resend code in 0:${String(cooldown.remaining).padStart(2, "0")}`
          : "Resend code"}
      </Button>
    </div>
  );
}
