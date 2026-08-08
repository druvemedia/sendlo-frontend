"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { PasswordInput } from "@/components/shared/password-input";
import { PasswordStrength } from "@/components/shared/password-strength";
import { useChangePassword } from "@/hooks/auth/useChangePassword";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { passwordErrors } from "@/lib/validation";

interface ChangePasswordDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog({ open, onClose }: ChangePasswordDialogProps) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const changePassword = useChangePassword();

  useEffect(() => {
    if (!open) {
      setCurrent("");
      setNext("");
      setConfirm("");
      setTouched(false);
      setSubmitState("idle");
      changePassword.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const nextErrors = passwordErrors(next);
  const mismatch = touched && confirm.length > 0 && confirm !== next;
  const error = changePassword.error instanceof ApiError ? changePassword.error : null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (nextErrors.length > 0 || confirm !== next) return;
    setSubmitState("loading");
    changePassword.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          setSubmitState("success");
          setTimeout(onClose, 700);
        },
        onError: () => setSubmitState("idle"),
      }
    );
  }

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
                <h2 className="text-[17px] font-semibold tracking-tight">Change password</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">Signs out your other devices.</p>
              </div>
              <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <ErrorBanner message={getDisplayMessage(error)} />}
              <FormField label="Current password" htmlFor="current-password">
                <PasswordInput
                  id="current-password"
                  autoComplete="current-password"
                  disabled={submitState !== "idle"}
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
              </FormField>
              <FormField
                label="New password"
                htmlFor="new-password"
                error={touched && nextErrors.length > 0 ? nextErrors[0] : undefined}
              >
                <PasswordInput
                  id="new-password"
                  autoComplete="new-password"
                  disabled={submitState !== "idle"}
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
                <PasswordStrength password={next} />
              </FormField>
              <FormField label="Confirm new password" htmlFor="confirm-password" error={mismatch ? "Passwords don't match" : undefined}>
                <PasswordInput
                  id="confirm-password"
                  autoComplete="new-password"
                  disabled={submitState !== "idle"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </FormField>
              <SubmitButton state={submitState} idleLabel="Change password" loadingLabel="Saving…" className="h-11" />
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
