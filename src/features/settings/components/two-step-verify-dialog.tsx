"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { UseMutationResult } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpInput } from "@/features/auth/components/otp-input";
import { ApiError } from "@/lib/api/envelope";

interface TwoStepVerifyDialogProps {
  trigger: React.ReactElement;
  fieldId: string;
  fieldLabel: string;
  fieldType: "email" | "tel";
  fieldPlaceholder: string;
  startTitle: string;
  startDescription: string;
  verifyDescription: (value: string) => string;
  startSuccessMessage: string;
  verifySuccessMessage: string;
  conflictErrorMessage: string;
  genericStartErrorMessage: string;
  startMutation: UseMutationResult<unknown, unknown, string>;
  verifyMutation: UseMutationResult<unknown, unknown, string>;
}

// Shared shape behind EmailChangeDialog / PhoneChangeDialog — both are a
// structurally identical two-step start/verify pair (guide §01 §11); only the
// field, copy, and mutation hooks differ between the two.
export function TwoStepVerifyDialog({
  trigger,
  fieldId,
  fieldLabel,
  fieldType,
  fieldPlaceholder,
  startTitle,
  startDescription,
  verifyDescription,
  startSuccessMessage,
  verifySuccessMessage,
  conflictErrorMessage,
  genericStartErrorMessage,
  startMutation,
  verifyMutation,
}: TwoStepVerifyDialogProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"start" | "verify">("start");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setStep("start");
    setValue("");
    setCode("");
    setError(null);
  }

  async function handleStart() {
    try {
      await startMutation.mutateAsync(value);
      toast.success(startSuccessMessage);
      setStep("verify");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? conflictErrorMessage : genericStartErrorMessage);
    }
  }

  async function handleVerify() {
    try {
      await verifyMutation.mutateAsync(code);
      toast.success(verifySuccessMessage);
      setOpen(false);
      reset();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 422
          ? "That request expired. Start again."
          : "Incorrect or expired code."
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={trigger}>{(trigger.props as { children?: React.ReactNode }).children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{step === "start" ? startTitle : "Enter verification code"}</DialogTitle>
          <DialogDescription>
            {step === "start" ? startDescription : verifyDescription(value)}
          </DialogDescription>
        </DialogHeader>

        {step === "start" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={fieldId}>{fieldLabel}</Label>
            <Input
              id={fieldId}
              type={fieldType}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={fieldPlaceholder}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <OtpInput value={code} onChange={setCode} error={!!error} />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        )}

        <DialogFooter>
          {step === "start" ? (
            <Button onClick={handleStart} disabled={!value || startMutation.isPending}>
              {startMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Send code
            </Button>
          ) : (
            <Button onClick={handleVerify} disabled={code.length !== 6 || verifyMutation.isPending}>
              {verifyMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Confirm
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
