"use client";

import { TwoStepVerifyDialog } from "@/features/settings/components/two-step-verify-dialog";
import { useChangePhoneStart, useChangePhoneVerify } from "@/hooks/auth/useAccountChange";

// Two-step start/verify pair — structurally identical to email change. Guide
// §01 §11. This is the path a Google-only account (no phone yet) needs to
// reach the capability gate's phone_verified check.
export function PhoneChangeDialog({ trigger }: { trigger: React.ReactElement }) {
  const start = useChangePhoneStart();
  const verify = useChangePhoneVerify();

  return (
    <TwoStepVerifyDialog
      trigger={trigger}
      fieldId="newPhone"
      fieldLabel="New phone number"
      fieldType="tel"
      fieldPlaceholder="98765 43210"
      startTitle="Change phone number"
      startDescription="We'll send a code to your new phone number to confirm it."
      verifyDescription={(value) => `We sent a code to ${value}.`}
      startSuccessMessage="Verification code sent to your new phone number"
      verifySuccessMessage="Phone number updated"
      conflictErrorMessage="That phone number is already in use."
      genericStartErrorMessage="Couldn't send a code. Check the number and try again."
      startMutation={start}
      verifyMutation={verify}
    />
  );
}
