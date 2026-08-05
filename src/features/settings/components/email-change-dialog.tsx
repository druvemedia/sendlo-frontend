"use client";

import { TwoStepVerifyDialog } from "@/features/settings/components/two-step-verify-dialog";
import { useChangeEmailStart, useChangeEmailVerify } from "@/hooks/auth/useAccountChange";

// Two-step start/verify pair — the new identifier gets a 10-minute pending
// window server-side. Guide §01 §11.
export function EmailChangeDialog({ trigger }: { trigger: React.ReactElement }) {
  const start = useChangeEmailStart();
  const verify = useChangeEmailVerify();

  return (
    <TwoStepVerifyDialog
      trigger={trigger}
      fieldId="newEmail"
      fieldLabel="New email"
      fieldType="email"
      fieldPlaceholder="you@example.com"
      startTitle="Change email"
      startDescription="We'll send a code to your new email to confirm it."
      verifyDescription={(value) => `We sent a code to ${value}.`}
      startSuccessMessage="Verification code sent to your new email"
      verifySuccessMessage="Email updated"
      conflictErrorMessage="That email is already in use."
      genericStartErrorMessage="Couldn't send a code. Check the address and try again."
      startMutation={start}
      verifyMutation={verify}
    />
  );
}
