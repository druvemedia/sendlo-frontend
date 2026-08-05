"use client";

import { ExternalLink, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInvoices } from "@/hooks/payment/useInvoices";
import { formatDate, formatPaise } from "@/lib/format";

const STATUS_MAP: Record<string, string> = {
  PAID: "paid",
  ISSUED: "pending",
  VOID: "inactive",
};

export default function InvoicesPage() {
  const { data: invoices, isLoading, isError, error, refetch } = useInvoices();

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

      {!isLoading && !isError && invoices?.length === 0 && (
        <EmptyState icon={FileText} title="No invoices yet" description="Your invoice history will appear here." />
      )}

      {!isLoading && invoices && invoices.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((invoice) => (
              <TableRow key={invoice.id}>
                <TableCell className="font-mono text-xs">
                  {invoice.provider_invoice_number ?? invoice.provider_invoice_id}
                </TableCell>
                <TableCell className="font-medium">{formatPaise(invoice.amount, invoice.currency)}</TableCell>
                <TableCell>
                  <StatusBadge status={STATUS_MAP[invoice.status] ?? "inactive"} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {invoice.paid_at ? formatDate(invoice.paid_at) : invoice.issued_at ? formatDate(invoice.issued_at) : "—"}
                </TableCell>
                <TableCell>
                  {invoice.invoice_url && (
                    <Button variant="ghost" size="icon-xs" render={<a href={invoice.invoice_url} target="_blank" rel="noreferrer" />}>
                      <ExternalLink className="size-3.5" />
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
