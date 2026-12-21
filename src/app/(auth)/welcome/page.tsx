"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { auth } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CodeStep } from "@/components/shared/code-step";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { SubmitButton } from "@/components/shared/submit-button";
import { RegisterSuccessTransition } from "@/components/auth/register-success-transition";
import { useMe } from "@/hooks/auth/useMe";
import { useUpdateProfile } from "@/hooks/auth/useUpdateProfile";
import { isEmail } from "@/lib/validation";
import { useAuth } from "@/providers/AuthProvider";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { useAuthStore } from "@/store/authStore";
import type { StepUpChallenge, User } from "@/types/auth";

/** What auth-service calls an account until its owner enters a name (`PLACEHOLDER_NAME`). */
const PLACEHOLDER_NAME = "Sendlo user";

/**
 * The rest of signing up, for an account created from a mobile number (`onboarding_required`): a name, and a verified
 * email to recover the account with. ProtectedLayout sends every such account here, so leaving and coming back works.
 */
export default function WelcomePage() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const me = useMe();
  const [done, setDone] = useState(false);
  const onboarded = me.data && !me.data.onboarding_required;

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    else if (onboarded && !done) router.replace("/dashboard");
  }, [status, onboarded, done, router]);

  if (done) return <RegisterSuccessTransition onDone={() => router.push("/dashboard")} />;
  if (me.isError) {
    return (
      <div className="space-y-6">
        <ErrorBanner
          message={me.error instanceof ApiError ? getDisplayMessage(me.error) : "Something went wrong. Please try again."}
        />
        <Button className="h-12 w-full rounded-xl text-[15px]" onClick={() => void me.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!me.data || onboarded || status !== "authenticated") {
    return (
      <div className="flex h-40 items-center justify-center" role="status" aria-label="Loading">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return (
    <WelcomeSteps
      user={me.data}
      onVerified={async () => {
        setDone(true); // before the refetch, which would otherwise redirect past the transition
        await me.refetch();
      }}
    />
  );
}

function WelcomeSteps({ user, onVerified }: { user: User; onVerified: () => Promise<void> }) {
  const { logout } = useAuth();
  const updateProfile = useUpdateProfile();
  const [name, setName] = useState(user.name === PLACEHOLDER_NAME ? "" : user.name);
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [stepUp, setStepUp] = useState<StepUpChallenge | null>(null);
  const [step, setStep] = useState<"details" | "step-up" | "code">("details");

  const start = useMutation({
    retry: false,
    mutationFn: async () => {
      if (name.trim() !== user.name) await updateProfile.mutateAsync({ name: name.trim() });
      try {
        await auth.changeEmailStart({ new_email: email });
        setStep("code");
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "REAUTHENTICATION_REQUIRED") throw error;
        // Signed in more than 10 minutes ago: first a code to the account's own number.
        setStepUp(await auth.stepUpRequest());
        setStep("step-up");
      }
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = {
      name: name.trim() ? undefined : "Enter your name",
      email: isEmail(email) ? undefined : "Enter a valid email address",
    };
    setErrors(found);
    if (!found.name && !found.email) start.mutate();
  }

  const apiError = start.error instanceof ApiError ? start.error : null;
  const [title, description] = {
    details: ["Finish setting up", "Your email is for receipts, and to get back in if you lose your number."],
    "step-up": ["Confirm it's you", `First, enter the code we sent to ${stepUp?.destination}.`],
    code: ["Check your email", `We sent a 6-digit code to ${email}.`],
  }[step];

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight text-balance">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {step === "details" && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}
          <FormField label="Name" htmlFor="name" error={errors.name}>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Enter your name"
              maxLength={255}
              disabled={start.isPending}
              className="h-12 rounded-xl text-[15px]"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
          <FormField label="Email address" htmlFor="email" error={errors.email}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@business.com"
              disabled={start.isPending}
              className="h-12 rounded-xl text-[15px]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
          <SubmitButton
            state={start.isPending ? "loading" : "idle"}
            idleLabel="Continue"
            loadingLabel="Sending code…"
            className="mt-2"
          />
        </form>
      )}

      {step === "step-up" && (
        <CodeStep
          key="step-up"
          onSubmit={async (code) => {
            await auth.changeEmailStart({ new_email: email, otp_code: code });
            setStep("code");
          }}
          onResend={() => auth.stepUpRequest()}
        />
      )}

      {step === "code" && (
        <CodeStep
          key="code"
          onSubmit={async (code) => {
            await auth.changeEmailVerify({ code });
            await onVerified();
          }}
          onResend={async () => {
            // Needs a recent sign-in or a step-up code again; starting over covers both.
            try {
              await auth.changeEmailStart({ new_email: email });
            } catch (error) {
              if (error instanceof ApiError && error.code === "REAUTHENTICATION_REQUIRED") return setStep("details");
              throw error;
            }
          }}
          errorMessage={(error) =>
            error.code === "IDENTIFIER_IN_USE" ? (
              <>
                You already have a Sendlo account with this email.{" "}
                <Link href="/recover" className="font-medium underline">
                  Use that account with your number
                </Link>
              </>
            ) : undefined
          }
        />
      )}

      {step !== "details" && (
        <Button type="button" variant="ghost" className="h-10 w-full rounded-xl" onClick={() => setStep("details")}>
          Use a different email
        </Button>
      )}

      <p className="text-center text-sm text-muted-foreground">
        Signed in with the wrong number?{" "}
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => void logout()}>
          Sign out
        </button>
      </p>
    </div>
  );
}
