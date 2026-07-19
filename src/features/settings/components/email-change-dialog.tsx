"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
import { useChangeEmailStart, useChangeEmailVerify } from "@/hooks/auth/useAccountChange";
import { ApiError } from "@/lib/api/envelope";

// Two-step start/verify pair — the new identifier gets a 10-minute pending
// window server-side. Guide §01 §11.
export function EmailChangeDialog({ trigger }: { trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"start" | "verify">("start");
  const [newEmail, setNewEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useChangeEmailStart();
  const verify = useChangeEmailVerify();

  function reset() {
    setStep("start");
    setNewEmail("");
    setCode("");
    setError(null);
  }

  async function handleStart() {
    try {
      await start.mutateAsync(newEmail);
      toast.success("Verification code sent to your new email");
      setStep("verify");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "That email is already in use." : "Couldn't send a code. Check the address and try again.");
    }
  }

  async function handleVerify() {
    try {
      await verify.mutateAsync(code);
      toast.success("Email updated");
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
          <DialogTitle>{step === "start" ? "Change email" : "Enter verification code"}</DialogTitle>
          <DialogDescription>
            {step === "start"
              ? "We'll send a code to your new email to confirm it."
              : `We sent a code to ${newEmail}.`}
          </DialogDescription>
        </DialogHeader>

        {step === "start" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newEmail">New email</Label>
            <Input
              id="newEmail"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="you@example.com"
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
            <Button onClick={handleStart} disabled={!newEmail || start.isPending}>
              {start.isPending && <Loader2 className="size-4 animate-spin" />}
              Send code
            </Button>
          ) : (
            <Button onClick={handleVerify} disabled={code.length !== 6 || verify.isPending}>
              {verify.isPending && <Loader2 className="size-4 animate-spin" />}
              Confirm
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
