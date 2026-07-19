"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/features/auth/components/otp-input";
import { useRegisterVerifyOtp, useRegisterResendOtp } from "@/hooks/auth/useRegistration";
import { useRegistrationStore } from "@/store/registration.store";
import { useRequireRegistration } from "@/hooks/auth/useRequireRegistration";
import { ApiError } from "@/lib/api/envelope";

const RESEND_COOLDOWN_SECONDS = 60; // mirrors auth-service's OTP_RESEND_COOLDOWN_SECONDS default

// Step 2 of registration ("verify_otp") — shared by the initial identifier
// and, after looping back through add-identifier, the second one too. Guide
// §01 §2.3.
export function OtpForm() {
  const router = useRouter();
  const registrationId = useRequireRegistration();
  const pendingChannel = useRegistrationStore((s) => s.pendingChannel);
  const email = useRegistrationStore((s) => s.email);
  const phone = useRegistrationStore((s) => s.phone);
  const verifyOtp = useRegisterVerifyOtp();
  const resendOtp = useRegisterResendOtp();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((s) => Math.max(s - 1, 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const identifierValue = pendingChannel === "phone" ? phone : email;

  async function handleVerify() {
    if (!registrationId || !pendingChannel) return;
    if (code.length !== 6) {
      setError("Enter the 6-digit code.");
      return;
    }
    try {
      const res = await verifyOtp.mutateAsync({ registration_id: registrationId, channel: pendingChannel, code });
      toast.success("Verified");
      router.push(res.next_step === "set_password" ? "/signup/set-password" : "/signup/add-identifier");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError("Too many incorrect attempts. Request a new code.");
      } else {
        setError("That code doesn't look right. Try again.");
      }
    }
  }

  async function handleResend() {
    if (!registrationId || !pendingChannel || cooldown > 0) return;
    try {
      await resendOtp.mutateAsync({ registration_id: registrationId, channel: pendingChannel });
      toast.success("Code resent");
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        toast.error("Please wait before requesting another code.");
      } else {
        toast.error("Couldn't resend the code.");
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/signup"
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back
      </Link>

      <div className="flex flex-col gap-1.5">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10">
          <KeyRound className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">Enter verification code</h1>
        <p className="text-sm text-muted-foreground">
          We sent a 6-digit code to{" "}
          {identifierValue ? <span className="font-medium text-foreground">{identifierValue}</span> : "you"}.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <OtpInput
          value={code}
          onChange={(v) => {
            setCode(v);
            setError(null);
          }}
          error={!!error}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}

        <Button onClick={handleVerify} className="h-9" disabled={verifyOtp.isPending}>
          {verifyOtp.isPending && <Loader2 className="size-4 animate-spin" />}
          Verify code
        </Button>
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Didn&apos;t get a code?{" "}
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resendOtp.isPending}
          className="font-medium text-primary hover:underline disabled:pointer-events-none disabled:text-muted-foreground disabled:no-underline"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend"}
        </button>
      </p>
    </div>
  );
}
