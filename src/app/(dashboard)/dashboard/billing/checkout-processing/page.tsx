"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useCheckoutSession } from "@/hooks/payment/useCheckoutSession";
import { useRetryPayment } from "@/hooks/payment/useRetryPayment";
import { useCheckoutFlow } from "@/hooks/payment/useCheckoutFlow";
import { formatPaise } from "@/lib/format";

// The success/failure screen is built directly on GET /checkout/session/{id}
// (docs/frontend-integration/08-payment-service.md) — never on the Razorpay
// widget's own client-side handler callback, which only proves the widget
// finished interacting, not that a charge actually captured.
function CheckoutProcessing() {
  const router = useRouter();
  const sessionId = useSearchParams().get("sessionId") ?? "";
  const { data: session } = useCheckoutSession(sessionId);
  const retryPayment = useRetryPayment();
  const { runCheckout } = useCheckoutFlow();

  const state = session?.state ?? "CREATED";
  const settled = state === "PAID" || state === "FAILED" || state === "EXPIRED" || state === "CANCELLED";

  async function handleRetry() {
    if (!session?.payment) return;
    const retried = await retryPayment.mutateAsync(session.payment.id);
    await runCheckout(retried.checkout);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Processing your payment" />
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 text-center">
        {!settled && <Loader2 className="size-10 animate-spin text-muted-foreground" />}
        {state === "PAID" && <CheckCircle2 className="size-10 text-emerald-500" />}
        {(state === "FAILED" || state === "EXPIRED" || state === "CANCELLED") && (
          <XCircle className="size-10 text-destructive" />
        )}

        <div className="flex max-w-sm flex-col gap-1.5">
          <h3 className="font-heading text-base font-semibold">
            {state === "PAID"
              ? "Payment successful"
              : state === "FAILED"
                ? "Payment failed"
                : state === "EXPIRED"
                  ? "Checkout expired"
                  : state === "CANCELLED"
                    ? "Checkout cancelled"
                    : "Confirming with Razorpay"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {state === "PAID" &&
              (session?.payment
                ? `${formatPaise(session.payment.amount, session.payment.currency)} confirmed.`
                : "Your subscription is now active.")}
            {state === "FAILED" && (session?.failure_reason || "Your payment could not be completed.")}
            {state === "EXPIRED" && "This checkout attempt expired before it was completed."}
            {state === "CANCELLED" && "This checkout attempt was cancelled."}
            {!settled && "This usually takes a few seconds — don't close this window."}
          </p>
        </div>

        {settled && (
          <div className="flex gap-2">
            {state === "FAILED" && session?.retry_allowed && (
              <Button variant="outline" onClick={handleRetry} disabled={retryPayment.isPending}>
                {retryPayment.isPending && <Loader2 className="size-4 animate-spin" />}
                Retry payment
              </Button>
            )}
            <Button onClick={() => router.push("/dashboard/billing/subscription")}>Go to billing</Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CheckoutProcessingPage() {
  return (
    <Suspense>
      <CheckoutProcessing />
    </Suspense>
  );
}
