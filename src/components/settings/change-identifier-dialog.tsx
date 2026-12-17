"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CodeStep } from "@/components/shared/code-step";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { PhoneInput } from "@/components/shared/phone-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { checkIndianMobile, formatPhone } from "@/lib/phone";
import { qk } from "@/lib/queryKeys";
import { isEmail } from "@/lib/validation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import type { StepUpChallenge } from "@/types/auth";

const CHANNELS = {
  email: {
    title: "Change email",
    intro: "We'll email you a 6-digit code to confirm it.",
    label: "New email address",
    /** The value to send, or what is wrong with it. */
    check: (value: string): { value?: string; error?: string } =>
      isEmail(value) ? { value } : { error: "Enter a valid email address" },
    start: (value: string, otpCode?: string) => auth.changeEmailStart({ new_email: value, otp_code: otpCode }),
    verify: (code: string) => auth.changeEmailVerify({ code }),
  },
  phone: {
    title: "Verify your phone",
    intro: "We'll text you a 6-digit code to confirm it. You sign in with this number.",
    label: "Phone number",
    check: (value: string): { value?: string; error?: string } => {
      const { e164, error } = checkIndianMobile(value);
      return { value: e164, error };
    },
    start: (value: string, otpCode?: string) => auth.changePhoneStart({ new_phone: value, otp_code: otpCode }),
    verify: (code: string) => auth.changePhoneVerify({ code }),
  },
} as const;

interface ChangeIdentifierDialogProps {
  channel: keyof typeof CHANNELS;
  open: boolean;
  onClose: () => void;
}

/**
 * Enter the new email or number → (if the sign-in is not recent) a code to a contact the account already has → a code
 * to the new one.
 */
export function ChangeIdentifierDialog({ channel, open, onClose }: ChangeIdentifierDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={CHANNELS[channel].title}
            className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,400px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            {/* Mounted per opening, so it always starts from the first step. */}
            <ChangeIdentifierSteps channel={channel} onClose={onClose} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function ChangeIdentifierSteps({ channel, onClose }: Omit<ChangeIdentifierDialogProps, "open">) {
  const config = CHANNELS[channel];
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  /** The checked email or E.164 number: what is sent and shown after the first step. */
  const [value, setValue] = useState("");
  const [valueError, setValueError] = useState<string>();
  const [stepUp, setStepUp] = useState<StepUpChallenge | null>(null);
  const [step, setStep] = useState<"value" | "step-up" | "code">("value");

  const start = useMutation({
    retry: false,
    mutationFn: async (newValue: string) => {
      try {
        await config.start(newValue);
        setStep("code");
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "REAUTHENTICATION_REQUIRED") throw error;
        setStepUp(await auth.stepUpRequest());
        setStep("step-up");
      }
    },
  });

  function handleStart(e: React.FormEvent) {
    e.preventDefault();
    const checked = config.check(input);
    setValueError(checked.error);
    if (!checked.value) return;
    setValue(checked.value);
    start.mutate(checked.value);
  }

  const apiError = start.error instanceof ApiError ? start.error : null;
  const [title, description] = {
    value: [config.title, config.intro],
    "step-up": ["Confirm it's you", `First, enter the code we sent to ${stepUp?.destination}.`],
    code: ["Enter the code", `Sent to ${formatPhone(value)}.`],
  }[step];

  return (
    <>
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>

      {step === "value" && (
        <form onSubmit={handleStart} className="space-y-4" noValidate>
          {apiError && <ErrorBanner message={getDisplayMessage(apiError)} />}
          <FormField label={config.label} htmlFor="new-identifier" error={valueError}>
            {channel === "phone" ? (
              <PhoneInput
                id="new-identifier"
                disabled={start.isPending}
                className="h-11 rounded-xl text-[15px]"
                value={input}
                onValueChange={setInput}
              />
            ) : (
              <Input
                id="new-identifier"
                type="email"
                autoComplete="email"
                placeholder="you@business.com"
                disabled={start.isPending}
                className="h-11 rounded-xl"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
            )}
          </FormField>
          <SubmitButton
            state={start.isPending ? "loading" : "idle"}
            idleLabel="Send code"
            loadingLabel="Sending…"
            className="h-11"
          />
        </form>
      )}

      {step === "step-up" && (
        <CodeStep
          key="step-up"
          onSubmit={async (code) => {
            await config.start(value, code);
            setStep("code");
          }}
          onResend={() => auth.stepUpRequest()}
        />
      )}

      {step === "code" && (
        <div className="space-y-3">
          <CodeStep
            key="code"
            onSubmit={async (code) => {
              await config.verify(code);
              await queryClient.invalidateQueries({ queryKey: qk.me });
              onClose();
            }}
            onResend={async () => {
              // Needs a recent sign-in or a step-up code again; starting over covers both.
              try {
                await config.start(value);
              } catch (error) {
                if (error instanceof ApiError && error.code === "REAUTHENTICATION_REQUIRED") return setStep("value");
                throw error;
              }
            }}
          />
          <Button type="button" variant="ghost" className="h-10 w-full rounded-xl" onClick={() => setStep("value")}>
            {channel === "email" ? "Use a different email" : "Use a different number"}
          </Button>
        </div>
      )}
    </>
  );
}
