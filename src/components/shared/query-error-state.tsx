import Link from "next/link";
import { AlertCircle, Camera, MailWarning, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { CAPABILITY_CODES } from "@/constants/capabilityCodes";
import { getDisplayMessage, isCapabilityError, capabilityErrorRoute } from "@/lib/error-messages";
import { ApiError } from "@/lib/api/envelope";

// Reactive fallback for the 403 capability codes (state can change mid-session
// even after AutomationCapabilityGate's proactive check — guide §4.11/§10.2),
// plus a generic retry state for everything else. Never a silent blank screen
// on a failed query — guide §11.1/§19.4.
export function QueryErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (isCapabilityError(error)) {
    const code = (error as ApiError).code;
    const route = capabilityErrorRoute(code);
    const isInstagram =
      code === CAPABILITY_CODES.INSTAGRAM_NOT_CONNECTED || code === CAPABILITY_CODES.INSTAGRAM_RECONNECT_REQUIRED;
    const isPhone = code === CAPABILITY_CODES.PHONE_NOT_VERIFIED;

    return (
      <EmptyState
        icon={isInstagram ? Camera : isPhone ? PhoneOff : MailWarning}
        title={getDisplayMessage(error)}
        description="Complete this step to continue."
        action={<Button render={<Link href={route} />}>{isInstagram ? "Go to Instagram Accounts" : "Go to Settings"}</Button>}
      />
    );
  }

  // A request-id only helps for a genuinely opaque failure (uncaught 500,
  // network error) — typed AppException/capability errors already have a
  // clear code and don't need a support-correlation reference (guide §19
  // Production Best Practices, "Correlation ids for support").
  const requestId = error instanceof ApiError && !error.code ? error.requestId : null;

  return (
    <EmptyState
      icon={AlertCircle}
      title="Something went wrong"
      description={getDisplayMessage(error)}
      action={
        onRetry || requestId ? (
          <div className="flex flex-col items-center gap-2">
            {onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>}
            {requestId && <p className="font-mono text-xs text-muted-foreground">Reference: {requestId}</p>}
          </div>
        ) : undefined
      }
    />
  );
}
