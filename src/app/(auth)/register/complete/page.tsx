"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { RegisterSuccessTransition } from "@/components/auth/register-success-transition";
import { useRegisterComplete } from "@/hooks/auth/useRegisterComplete";
import { useRegistrationStore } from "@/store/registrationStore";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

/** Both identifiers are verified: create the account without asking for anything else. */
export default function RegisterCompletePage() {
  const router = useRouter();
  const complete = useRegisterComplete();
  const resetRegistration = useRegistrationStore((s) => s.reset);
  const setStep = useRegistrationStore((s) => s.setStep);
  const started = useRef(false);

  // The finished registration is cleared only once this page is left. Clearing it while still here sends the step back
  // to "start", and RegisterLayout would then replace the URL with /register, overriding the push to the dashboard.
  useEffect(
    () => () => {
      if (useRegistrationStore.getState().step === "done") useRegistrationStore.getState().reset();
    },
    [],
  );

  useEffect(() => {
    if (started.current) return; // a registration completes once; StrictMode runs effects twice
    started.current = true;
    complete.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (complete.isSuccess) {
    return (
      <RegisterSuccessTransition
        onDone={() => {
          setStep("done"); // RegisterLayout leaves a finished registration alone
          router.push("/dashboard");
        }}
      />
    );
  }

  if (!complete.isError) {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center" role="status">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
        <p className="text-[15px] font-medium">Creating your workspace…</p>
      </div>
    );
  }

  const error = complete.error instanceof ApiError ? complete.error : null;
  // 404: the registration expired. 409: someone else took the number or email meanwhile. Retrying can't help.
  const mustRestart = error?.status === 404 || error?.status === 409;
  return (
    <div className="space-y-6">
      <h1 className="text-[26px] font-semibold tracking-tight text-balance">We couldn&apos;t finish signing you up</h1>
      <ErrorBanner message={error ? getDisplayMessage(error) : "Something went wrong. Please try again."} />
      <Button
        className="h-12 w-full rounded-xl text-[15px]"
        onClick={() => {
          if (!mustRestart) return complete.mutate();
          resetRegistration(); // RegisterLayout returns to step 1
        }}
      >
        {mustRestart ? "Start again" : "Try again"}
      </Button>
    </div>
  );
}
