"use client";

import { Loader2, Receipt } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePayments } from "@/hooks/payment/usePayments";
import { useRetryPayment } from "@/hooks/payment/useRetryPayment";
import { useCheckoutFlow } from "@/hooks/payment/useCheckoutFlow";
import { formatDate, formatPaise } from "@/lib/format";

const STATUS_MAP: Record<string, string> = {
  CAPTURED: "paid",
  AUTHORIZED: "pending",
  CREATED: "pending",
  FAILED: "failed",
  REFUNDED: "inactive",
};

export default function PaymentsPage() {
  const { data: payments, isLoading, isError, error, refetch } = usePayments();
  const retryPayment = useRetryPayment();
  const { runCheckout } = useCheckoutFlow();

  // Not every FAILED payment is retryable (an AUTO subscription's failed
  // renewal is Razorpay's own dunning schedule, not this endpoint's job) —
  // there's no client-side field to know in advance, so the button is shown
  // for any FAILED row and a 409 PaymentNotRetryable surfaces as a toast.
  async function handleRetry(paymentId: string) {
    const retried = await retryPayment.mutateAsync(paymentId);
    await runCheckout(retried.checkout);
  }

  return (
    <>
      {isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && payments?.length === 0 && (
        <EmptyState icon={Receipt} title="No payments yet" description="Your payment history will appear here." />
      )}

      {!isLoading && payments && payments.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Amount</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-medium">{formatPaise(payment.amount, payment.currency)}</TableCell>
                <TableCell className="text-muted-foreground">{payment.method ?? "—"}</TableCell>
                <TableCell>
                  <StatusBadge status={STATUS_MAP[payment.status] ?? "inactive"} />
                  {payment.status === "FAILED" && payment.error_description && (
                    <p className="mt-1 text-xs text-muted-foreground">{payment.error_description}</p>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {payment.captured_at ? formatDate(payment.captured_at) : formatDate(payment.created_at)}
                </TableCell>
                <TableCell>
                  {payment.status === "FAILED" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleRetry(payment.id)}
                      disabled={retryPayment.isPending}
                    >
                      {retryPayment.isPending && retryPayment.variables === payment.id && (
                        <Loader2 className="size-3.5 animate-spin" />
                      )}
                      Retry
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
