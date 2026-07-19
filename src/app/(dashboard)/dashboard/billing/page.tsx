"use client";

import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CreditCard, Download } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { billingService } from "@/services/billing.service";
import { PLAN_LIMITS } from "@/config/constants";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";

const CURRENT_USAGE = { messages: 8420, automations: 6, accounts: 3 };

// BACKEND NOT IMPLEMENTED YET — there is no billing/subscription/plan service
// or plan field on the real User at all (see backend guide §00 §3.6). Plan is
// hardcoded here rather than read off the auth user, which has no such field.
// KEEP THIS UI. TODO: wire to a real plan field once a billing service exists.
// Routed through a function (rather than a bare literal) so TS treats `plan`
// as the general union for downstream checks like `=== -1`, not the narrowed
// literal "pro" — this is placeholder billing data, not meant to prove only
// one plan is reachable.
function getCurrentPlan(): keyof typeof PLAN_LIMITS {
  return "pro";
}

export default function BillingPage() {
  const plan = getCurrentPlan();
  const limits = PLAN_LIMITS[plan];

  const { data: invoices, isLoading } = useQuery({
    queryKey: ["invoices"],
    queryFn: billingService.listInvoices,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Billing" description="Manage your subscription, usage, and invoices." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Current plan</CardTitle>
            <StatusBadge status="active" />
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-2xl font-semibold capitalize">{plan}</span>
              <span className="text-sm text-muted-foreground">plan</span>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Messages used</span>
                  <span className="font-medium">
                    {formatNumber(CURRENT_USAGE.messages)} / {formatNumber(limits.messages)}
                  </span>
                </div>
                <Progress value={(CURRENT_USAGE.messages / limits.messages) * 100} />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Automations</span>
                  <span className="font-medium">
                    {CURRENT_USAGE.automations} / {limits.automations === -1 ? "Unlimited" : limits.automations}
                  </span>
                </div>
                {limits.automations !== -1 && (
                  <Progress value={(CURRENT_USAGE.automations / limits.automations) * 100} />
                )}
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Connected accounts</span>
                  <span className="font-medium">
                    {CURRENT_USAGE.accounts} / {limits.accounts === -1 ? "Unlimited" : limits.accounts}
                  </span>
                </div>
                {limits.accounts !== -1 && (
                  <Progress value={(CURRENT_USAGE.accounts / limits.accounts) * 100} />
                )}
              </div>
            </div>

            <Button className="w-fit" onClick={() => toast("This would open the plan upgrade flow.")}>
              Upgrade plan
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Payment method</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-lg border border-border p-3">
              <div className="flex size-9 items-center justify-center rounded-lg bg-accent">
                <CreditCard className="size-4 text-accent-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">Visa •••• 4242</p>
                <p className="text-xs text-muted-foreground">Expires 08/28</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => toast("This would open payment method management.")}>
              Update payment method
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Invoices</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices?.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-mono text-xs">{invoice.id}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(invoice.date)}</TableCell>
                    <TableCell>{formatCurrency(invoice.amount)}</TableCell>
                    <TableCell><StatusBadge status={invoice.status} /></TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon-xs">
                        <Download className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
