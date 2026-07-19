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
import { useChangePhoneStart, useChangePhoneVerify } from "@/hooks/auth/useAccountChange";
import { ApiError } from "@/lib/api/envelope";

// Two-step start/verify pair — structurally identical to email change. Guide
// §01 §11. This is the path a Google-only account (no phone yet) needs to
// reach the capability gate's phone_verified check.
export function PhoneChangeDialog({ trigger }: { trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"start" | "verify">("start");
  const [newPhone, setNewPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useChangePhoneStart();
  const verify = useChangePhoneVerify();

  function reset() {
    setStep("start");
    setNewPhone("");
    setCode("");
    setError(null);
  }

  async function handleStart() {
    try {
      await start.mutateAsync(newPhone);
      toast.success("Verification code sent to your new phone number");
      setStep("verify");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "That phone number is already in use." : "Couldn't send a code. Check the number and try again.");
    }
  }

  async function handleVerify() {
    try {
      await verify.mutateAsync(code);
      toast.success("Phone number updated");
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
          <DialogTitle>{step === "start" ? "Change phone number" : "Enter verification code"}</DialogTitle>
          <DialogDescription>
            {step === "start"
              ? "We'll send a code to your new phone number to confirm it."
              : `We sent a code to ${newPhone}.`}
          </DialogDescription>
        </DialogHeader>

        {step === "start" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newPhone">New phone number</Label>
            <Input
              id="newPhone"
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="98765 43210"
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
            <Button onClick={handleStart} disabled={!newPhone || start.isPending}>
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
