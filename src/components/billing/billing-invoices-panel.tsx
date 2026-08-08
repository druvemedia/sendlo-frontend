"use client";

import { format } from "date-fns";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInvoices } from "@/hooks/payment/useInvoices";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

const STATUS_TONE: Record<string, string> = {
  PAID: "bg-success/15 text-success",
  ISSUED: "bg-secondary text-muted-foreground",
  VOID: "bg-destructive/15 text-destructive",
};

export function BillingInvoicesPanel() {
  const { data: invoices, isLoading, isError, error, refetch } = useInvoices();

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Invoices</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Your billing history.</p>

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load invoices."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !invoices?.length ? (
        <p className="mt-6 text-[12.5px] text-muted-foreground">No invoices yet.</p>
      ) : (
        <table className="mt-4 w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
              <th className="pb-2.5 font-bold">Date</th>
              <th className="pb-2.5 font-bold">Amount</th>
              <th className="pb-2.5 font-bold">Status</th>
              <th className="pb-2.5" />
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-border last:border-none">
                <td className="py-3">{inv.issued_at ? format(new Date(inv.issued_at), "MMM d, yyyy") : "—"}</td>
                <td className="py-3 tabular-nums">
                  {inv.currency} {(inv.amount / 100).toLocaleString()}
                </td>
                <td className="py-3">
                  <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${STATUS_TONE[inv.status]}`}>{inv.status}</span>
                </td>
                <td className="py-3 text-right">
                  {inv.invoice_url && (
                    <a
                      href={inv.invoice_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
                    >
                      <Download className="size-3" />
                      PDF
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
