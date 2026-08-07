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
import { useChangePhoneStart } from "@/hooks/auth/useChangePhoneStart";
import { useChangePhoneVerify } from "@/hooks/auth/useChangePhoneVerify";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { isPlausiblePhone } from "@/lib/validation";

interface VerifyPhoneDialogProps {
  open: boolean;
  onClose: () => void;
}

export function VerifyPhoneDialog({ open, onClose }: VerifyPhoneDialogProps) {
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");

  const changeStart = useChangePhoneStart();
  const changeVerify = useChangePhoneVerify();

  useEffect(() => {
    if (!open) {
      setPhone("");
      setPhoneError(null);
      setCode("");
      setStep("phone");
      setSubmitState("idle");
    }
  }, [open]);

  function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isPlausiblePhone(phone)) {
      setPhoneError("Enter a valid phone number");
      return;
    }
    setPhoneError(null);
    setSubmitState("loading");
    changeStart.mutate(
      { new_phone: phone },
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
                  {step === "phone" ? "Verify your phone" : "Enter the code"}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {step === "phone"
                    ? "We'll text you a 6-digit code to confirm it."
                    : `Sent to ${phone}.`}
                </p>
              </div>
              <button
                onClick={onClose}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            {step === "phone" ? (
              <form onSubmit={handleSendCode} className="space-y-4">
                {startError && <ErrorBanner message={getDisplayMessage(startError)} />}
                <FormField label="Phone number" htmlFor="verify-phone" error={phoneError ?? undefined}>
                  <Input
                    id="verify-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="98765 43210"
                    disabled={submitState !== "idle"}
                    className="h-11 rounded-xl"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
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
                  onClick={() => setStep("phone")}
                >
                  Use a different number
                </Button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
