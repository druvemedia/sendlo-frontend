"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OtpInput } from "@/components/shared/otp-input";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { useChangeEmailStart } from "@/hooks/auth/useChangeEmailStart";
import { useChangeEmailVerify } from "@/hooks/auth/useChangeEmailVerify";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ChangeEmailDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ChangeEmailDialog({ open, onClose }: ChangeEmailDialogProps) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const changeStart = useChangeEmailStart();
  const changeVerify = useChangeEmailVerify();

  useEffect(() => {
    if (!open) {
      setEmail("");
      setEmailError(null);
      setCode("");
      setStep("email");
      setSubmitState("idle");
    }
  }, [open]);

  function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email)) {
      setEmailError("Enter a valid email address");
      return;
    }
    setEmailError(null);
    setSubmitState("loading");
    changeStart.mutate(
      { new_email: email },
      {
        onSuccess: () => {
          setSubmitState("idle");
          setStep("otp");
        },
        onError: () => setSubmitState("idle"),
      }
    );
  }

  function handleVerify(value: string) {
    setSubmitState("loading");
    changeVerify.mutate(
      { code: value },
      {
        onSuccess: () => {
          setSubmitState("success");
          setTimeout(onClose, 700);
        },
        onError: () => {
          setSubmitState("idle");
          setCode("");
        },
      }
    );
  }

  const startError = changeStart.error instanceof ApiError ? changeStart.error : null;
  const verifyError = changeVerify.error instanceof ApiError ? changeVerify.error : null;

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
            className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,400px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-6 shadow-2xl"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-[17px] font-semibold tracking-tight">
                  {step === "email" ? "Change email" : "Enter the code"}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {step === "email" ? "We'll email you a 6-digit code to confirm it." : `Sent to ${email}.`}
                </p>
              </div>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>

            {step === "email" ? (
              <form onSubmit={handleSendCode} className="space-y-4">
                {startError && <ErrorBanner message={getDisplayMessage(startError)} />}
                <FormField label="New email address" htmlFor="new-email" error={emailError ?? undefined}>
                  <Input
                    id="new-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@business.com"
                    disabled={submitState !== "idle"}
                    className="h-11 rounded-xl"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </FormField>
                <SubmitButton state={submitState} idleLabel="Send code" loadingLabel="Sending…" className="h-11" />
              </form>
            ) : (
              <div className="space-y-4">
                {verifyError && <ErrorBanner message={getDisplayMessage(verifyError)} />}
                <OtpInput
                  value={code}
                  onChange={setCode}
                  onComplete={handleVerify}
                  disabled={submitState !== "idle"}
                  error={Boolean(verifyError)}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full rounded-xl"
                  disabled={submitState !== "idle"}
                  onClick={() => setStep("email")}
                >
                  Use a different email
                </Button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
