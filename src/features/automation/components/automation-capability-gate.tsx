"use client";

import Link from "next/link";
import { Camera, Loader2, MailWarning, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { useMe } from "@/hooks/auth/useMe";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";

// Proactively checks the same conditions automation-service's capability gate
// enforces server-side (guide §01 §9), so the user sees the right prompt
// before attempting creation instead of via a caught 403. Only gates
// *creation* — viewing/reading other pages is never blocked on this.
export function AutomationCapabilityGate({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading: userLoading } = useMe();
  const { data: instagramStatus, isLoading: statusLoading } = useInstagramStatus();

  if (userLoading || statusLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (user && !user.email_verified) {
    return (
      <EmptyState
        icon={MailWarning}
        title="Verify your email first"
        description="You need a verified email address before creating automations."
        action={
          <Button render={<Link href="/dashboard/settings" />}>Go to settings</Button>
        }
      />
    );
  }

  if (user && !user.phone_verified) {
    return (
      <EmptyState
        icon={PhoneOff}
        title="Verify your phone number first"
        description="You need a verified phone number before creating automations."
        action={
          <Button render={<Link href="/dashboard/settings" />}>Go to settings</Button>
        }
      />
    );
  }

  if (instagramStatus && (!instagramStatus.connected || !instagramStatus.token_valid)) {
    return (
      <EmptyState
        icon={Camera}
        title={instagramStatus.connected ? "Reconnect Instagram" : "Connect Instagram first"}
        description={
          instagramStatus.connected
            ? "Your Instagram connection has expired. Reconnect to keep creating automations."
            : "You need a connected Instagram account before creating automations."
        }
        action={
          <Button render={<Link href="/dashboard/instagram-accounts" />}>Go to Instagram Accounts</Button>
        }
      />
    );
  }

  return <>{children}</>;
}
