"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { CodeStep } from "@/components/shared/code-step";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { PhoneInput } from "@/components/shared/phone-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { GoogleButton } from "@/components/auth/google-button";
import { useRequestPhoneCode, useVerifyPhoneCode } from "@/hooks/auth/useLogin";
import { useDeletionInfo } from "@/hooks/auth/useAccountDeletion";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { checkIndianMobile, formatPhone } from "@/lib/phone";

/** One entrance for everyone: the backend signs an existing number in and creates an account for a new one. */
export default function LoginPage() {
  const router = useRouter();
  const requestCode = useRequestPhoneCode();
  const verifyCode = useVerifyPhoneCode();
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string>();
  const [remember, setRemember] = useState(true);
  /** The number the code went to (E.164); unset while it is being entered. */
  const [sentTo, setSentTo] = useState<string>();

  function sendCode(e: React.FormEvent) {
    e.preventDefault();
    const { e164, error } = checkIndianMobile(phone);
    setPhoneError(error);
    if (e164) requestCode.mutate(e164, { onSuccess: () => setSentTo(e164) });
  }

  if (sentTo) {
    return (
      <div className="space-y-7">
        <div className="space-y-1.5">
          <h1 className="text-[26px] font-semibold tracking-tight text-balance">Enter the code</h1>
          <p className="text-sm text-muted-foreground">
            We sent a 6-digit code to{" "}
            <span className="font-medium text-foreground">{formatPhone(sentTo)}</span>.
          </p>
        </div>

        <CodeStep
          onSubmit={async (code) => {
            router.push(await verifyCode.mutateAsync({ phone: sentTo, code, remember }));
          }}
          onResend={() => requestCode.mutateAsync(sentTo)}
          // The code was right but the backend still refused (a suspended account, or one with an open deletion
          // request): it answers a bare 401 on purpose, so don't call it a wrong code. The hint below covers deletion.
          errorMessage={(error) => {
            if (error.code === "UNAUTHORIZED") return "This number can't sign in right now.";
            if (error.code !== "ACCOUNT_EXISTS") return undefined;
            return (
              <>
                This number is on a Sendlo account but was never confirmed there.{" "}
                <Link href="/recover" className="font-medium underline">
                  Sign in with your email first
                </Link>
              </>
            );
          }}
        />

        <Button type="button" variant="ghost" className="h-10 w-full rounded-xl" onClick={() => setSentTo(undefined)}>
          Use a different number
        </Button>

        <div className="space-y-1 text-center text-xs text-muted-foreground">
          <p>
            Is your account on another number?{" "}
            <Link href="/recover" className="font-medium text-primary hover:underline">
              Use your email instead
            </Link>
          </p>
          <DeletionRequestHint />
        </div>
      </div>
    );
  }

  const apiError = requestCode.error instanceof ApiError ? requestCode.error : null;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">Welcome to Sendlo 👋</h1>
        <p className="text-sm text-muted-foreground">
          Enter your mobile number to sign in or create an account. We&apos;ll text you a code.
        </p>
      </div>

      {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}

      <form onSubmit={sendCode} className="space-y-4" noValidate>
        <FormField
          label="Mobile number"
          htmlFor="phone"
          error={phoneError}
          action={
            <Link href="/recover" className="text-xs font-medium text-primary hover:underline">
              Can&apos;t use your number?
            </Link>
          }
        >
          <PhoneInput
            id="phone"
            disabled={requestCode.isPending}
            className="h-12 rounded-xl text-[15px]"
            value={phone}
            onValueChange={setPhone}
          />
        </FormField>

        <label className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
          <Checkbox checked={remember} onCheckedChange={(checked) => setRemember(checked === true)} />
          Remember me
        </label>

        <SubmitButton
          state={requestCode.isPending ? "loading" : "idle"}
          idleLabel="Send code"
          loadingLabel="Sending code…"
          className="mt-2"
        />
      </form>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <GoogleButton label="Continue with Google" onSuccess={() => router.push("/dashboard")} />
    </div>
  );
}

/**
 * Account deletion (V1.1): a user with an open deletion request can't sign in, and the backend never says why. While the deletion feature is live (its public wording loads), point to where the request can be
 * checked or cancelled.
 */
function DeletionRequestHint() {
  const info = useDeletionInfo();
  if (!info.isSuccess) return null;
  return (
    <p>
      Asked to delete your account?{" "}
      <Link href="/account-deletion" className="font-medium text-primary hover:underline">
        Check or cancel the request
      </Link>
    </p>
  );
}
