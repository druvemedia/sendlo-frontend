"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/error";

interface CapabilityErrorPanelProps {
  error: ApiError;
  onVerifyPhone: () => void;
  onConnectInstagram: () => void;
  connectPending?: boolean;
}

const COPY: Record<string, { title: string; message: string }> = {
  EMAIL_NOT_VERIFIED: { title: "Verify your email", message: "You need to verify your email before this will work." },
  PHONE_NOT_VERIFIED: { title: "Verify your phone", message: "You need to verify your phone number before this will work." },
  PASSWORD_NOT_SET: { title: "Add your mobile number", message: "Add a verified mobile number to your account before this will work." },
  INSTAGRAM_NOT_CONNECTED: { title: "Connect Instagram", message: "You need to connect an Instagram account before this will work." },
  INSTAGRAM_RECONNECT_REQUIRED: { title: "Reconnect Instagram", message: "Your Instagram connection has expired — reconnect to keep this working." },
};

/** Never show a raw "Forbidden" message for a capability-gate 403 — always an actionable interstitial,
 * routed by `error.code`. See docs/frontend-handbook/10-error-handling.md § "403 Forbidden (capability gate)". */
export function CapabilityErrorPanel({ error, onVerifyPhone, onConnectInstagram, connectPending }: CapabilityErrorPanelProps) {
  const code = error.code ?? "";
  const copy = COPY[code] ?? { title: "Action needed", message: error.message };

  return (
    <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
        <AlertTriangle className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold">{copy.title}</p>
        <p className="mt-0.5 text-[12.5px] text-muted-foreground">{copy.message}</p>
        <div className="mt-2.5">
          {/* PASSWORD_NOT_SET is the backend's old name for "no way to sign in": the fix is a verified number too. */}
          {(code === "PHONE_NOT_VERIFIED" || code === "PASSWORD_NOT_SET") && (
            <Button type="button" size="sm" className="rounded-lg" onClick={onVerifyPhone}>
              {code === "PASSWORD_NOT_SET" ? "Add mobile number" : "Verify phone"}
            </Button>
          )}
          {(code === "INSTAGRAM_NOT_CONNECTED" || code === "INSTAGRAM_RECONNECT_REQUIRED") && (
            <Button type="button" size="sm" className="rounded-lg" disabled={connectPending} onClick={onConnectInstagram}>
              {code === "INSTAGRAM_RECONNECT_REQUIRED" ? "Reconnect Instagram" : "Connect Instagram"}
            </Button>
          )}
          {code === "EMAIL_NOT_VERIFIED" && (
            <Button type="button" size="sm" className="rounded-lg" render={<Link href="/settings?tab=security" />}>
              Go to Settings
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
