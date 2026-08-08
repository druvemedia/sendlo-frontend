"use client";

import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePayments } from "@/hooks/payment/usePayments";
import { useRetryPayment } from "@/hooks/payment/useRetryPayment";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { useVerifyCheckout } from "@/hooks/payment/useVerifyCheckout";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const STATUS_TONE: Record<string, string> = {
  CAPTURED: "bg-success/15 text-success",
  AUTHORIZED: "bg-secondary text-muted-foreground",
  CREATED: "bg-secondary text-muted-foreground",
  FAILED: "bg-destructive/15 text-destructive",
  REFUNDED: "bg-warning/15 text-warning",
};

export function BillingPaymentsPanel() {
  const { data: payments, isLoading, isError, error: loadError, refetch } = usePayments();
  const retry = useRetryPayment();
  const verify = useVerifyCheckout();

  async function handleRetry(paymentId: string) {
    try {
      const { checkout } = await retry.mutateAsync(paymentId);
      openRazorpayCheckout({
        key: checkout.razorpay_key_id,
        amount: checkout.amount,
        currency: checkout.currency,
        name: "Sendlo",
        order_id: checkout.order_id,
        handler: (response) =>
          verify.mutate({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            razorpay_order_id: response.razorpay_order_id,
          }),
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? getDisplayMessage(err) : "This payment can't be retried.");
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Payment History</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Every charge attempt on this account.</p>

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {loadError instanceof ApiError ? getDisplayMessage(loadError) : "Couldn't load payment history."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !payments?.length ? (
        <p className="mt-6 text-[12.5px] text-muted-foreground">No payments yet.</p>
      ) : (
        <table className="mt-4 w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
              <th className="pb-2.5 font-bold">Date</th>
              <th className="pb-2.5 font-bold">Amount</th>
              <th className="pb-2.5 font-bold">Method</th>
              <th className="pb-2.5 font-bold">Status</th>
              <th className="pb-2.5" />
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-none">
                <td className="py-3">{format(new Date(p.created_at), "MMM d, yyyy")}</td>
                <td className="py-3 tabular-nums">
                  {p.currency} {(p.amount / 100).toLocaleString()}
                </td>
                <td className="py-3 capitalize">{p.method ?? "—"}</td>
                <td className="py-3">
                  <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${STATUS_TONE[p.status]}`}>{p.status}</span>
                </td>
                <td className="py-3 text-right">
                  {p.status === "FAILED" && (
                    <Button variant="outline" size="sm" disabled={retry.isPending} onClick={() => handleRetry(p.id)}>
                      Retry
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="mt-4 rounded-xl bg-secondary/60 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
        This is your payment history, not a saved card manager — there&apos;s no way to change your card on file yet
        for an auto-renewing plan.
      </div>
    </div>
  );
}
