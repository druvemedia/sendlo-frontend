"use client";

import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CodeStep } from "@/components/shared/code-step";
import { useRegistrationStore } from "@/store/registrationStore";
import { useRegisterVerifyOtp } from "@/hooks/auth/useRegisterVerifyOtp";
import { useRegisterResendOtp } from "@/hooks/auth/useRegisterResendOtp";
import { formatPhone } from "@/lib/phone";
import { ApiError } from "@/services/error";

export default function RegisterVerifyPage() {
  const pendingChannel = useRegistrationStore((s) => s.pendingChannel);
  const pendingValue = useRegistrationStore((s) => s.pendingValue);
  const setStep = useRegistrationStore((s) => s.setStep);
  const reset = useRegistrationStore((s) => s.reset);
  const verifyOtp = useRegisterVerifyOtp();
  const resendOtp = useRegisterResendOtp();

  if (!pendingChannel) return null;
  const isPhone = pendingChannel === "phone";

  async function orRestart(action: Promise<unknown>) {
    try {
      await action;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        toast.error("That registration session expired. Let's start again.");
        reset(); // RegisterLayout returns to step 1
      }
      throw error;
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">
          Verify your {isPhone ? "mobile number" : "email"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code we sent to{" "}
          <span className="font-medium text-foreground">{pendingValue && formatPhone(pendingValue)}</span>.
        </p>
      </div>

      <div className="space-y-3">
        <CodeStep
          key={pendingChannel}
          onSubmit={(code) => orRestart(verifyOtp.mutateAsync({ channel: pendingChannel, code }))}
          onResend={() => orRestart(resendOtp.mutateAsync(pendingChannel))}
          errorMessage={(error) =>
            error.code === "ACCOUNT_EXISTS" ? (
              <>
                You already have an account with this {isPhone ? "number" : "email"}.{" "}
                <Link href={isPhone ? "/login" : "/recover"} className="font-medium underline">
                  {isPhone ? "Log in instead" : "Recover it instead"}
                </Link>
              </>
            ) : undefined
          }
        />
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full rounded-xl"
          onClick={() => (isPhone ? reset() : setStep("add_missing_identifier"))}
        >
          Use a different {isPhone ? "number" : "email"}
        </Button>
      </div>
    </div>
  );
}
