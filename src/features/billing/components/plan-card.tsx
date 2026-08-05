import { Check, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatNumber, formatPaise } from "@/lib/format";
import type { CatalogPlanEntry, RenewalMode } from "@/types/payment";

const INTERVAL_LABEL: Record<string, string> = {
  ONE_TIME: "one-time",
  MONTHLY: "/ month",
  YEARLY: "/ year",
};

const LIMIT_LABEL: Record<string, string> = {
  accounts: "Instagram accounts",
  automations: "automations",
  message_templates: "message templates",
  active_workflows: "active workflows",
};

function limitHighlights(plan: CatalogPlanEntry): string[] {
  return Object.entries(plan.limits)
    .filter(([key]) => key in LIMIT_LABEL)
    .map(([key, value]) => `${value === -1 ? "Unlimited" : formatNumber(value as number)} ${LIMIT_LABEL[key]}`);
}

export function PlanCard({
  plan,
  onBuy,
  onSubscribe,
  pendingRenewalMode,
}: {
  plan: CatalogPlanEntry;
  onBuy: (planId: string) => void;
  onSubscribe: (planId: string, renewalMode: RenewalMode) => void;
  // Which renewal mode (if any) is mid-checkout for THIS plan — drives which
  // button shows a spinner, since a plan can offer two separate actions.
  pendingRenewalMode: RenewalMode | "order" | null;
}) {
  const cta = plan.display.cta ?? "BUY_NOW";
  const highlights = limitHighlights(plan);
  const canAuto = plan.billing_interval !== "ONE_TIME" && plan.allow_auto_subscription;
  const canManual = plan.billing_interval !== "ONE_TIME" && plan.allow_manual_payment;

  return (
    <Card className={cn(plan.display.is_popular && "border-primary ring-1 ring-primary")}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{plan.display.display_name ?? plan.name}</CardTitle>
          {plan.display.badge ? (
            <Badge>{plan.display.badge}</Badge>
          ) : (
            plan.billing_interval && plan.billing_interval !== "ONE_TIME" && (
              <Badge variant="outline">{plan.billing_interval}</Badge>
            )
          )}
        </div>
        {plan.description && <CardDescription>{plan.description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-baseline gap-1.5">
          <span className="font-heading text-2xl font-semibold">
            {plan.display.pricing?.primary ??
              (plan.amount !== null && plan.currency ? formatPaise(plan.amount, plan.currency) : "Custom")}
          </span>
          {plan.billing_interval && (
            <span className="text-sm text-muted-foreground">{INTERVAL_LABEL[plan.billing_interval]}</span>
          )}
        </div>
        {plan.display.pricing?.savings_badge && (
          <Badge variant="secondary" className="w-fit">{plan.display.pricing.savings_badge}</Badge>
        )}
        {!!plan.trial_days && plan.trial_days > 0 && (
          <p className="text-xs text-muted-foreground">{plan.trial_days}-day free trial</p>
        )}

        {highlights.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {highlights.map((h) => (
              <li key={h} className="flex items-center gap-2 text-sm text-muted-foreground">
                <Check className="size-3.5 shrink-0 text-primary" />
                {h}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-2">
          {cta === "CONTACT_SALES" && (
            <Button className="w-fit" variant="outline" render={<a href="mailto:sales@sendlo.com" />}>
              {plan.display.button_text ?? "Contact Sales"}
            </Button>
          )}

          {cta === "COMING_SOON" && (
            <Button className="w-fit" variant="outline" disabled>
              {plan.display.button_text ?? "Coming soon"}
            </Button>
          )}

          {(cta === "BUY_NOW" || cta === "START_TRIAL") && plan.id && plan.billing_interval === "ONE_TIME" && (
            <Button className="w-fit" onClick={() => onBuy(plan.id!)} disabled={pendingRenewalMode !== null}>
              {pendingRenewalMode === "order" && <Loader2 className="size-4 animate-spin" />}
              {plan.display.button_text ?? "Buy"}
            </Button>
          )}

          {(cta === "BUY_NOW" || cta === "START_TRIAL") && plan.id && plan.billing_interval !== "ONE_TIME" && (
            <>
              {canAuto && (
                <Button className="w-fit" onClick={() => onSubscribe(plan.id!, "AUTO")} disabled={pendingRenewalMode !== null}>
                  {pendingRenewalMode === "AUTO" && <Loader2 className="size-4 animate-spin" />}
                  {plan.display.button_text ?? "Subscribe"}
                </Button>
              )}
              {canManual && (
                <Button
                  className="w-fit"
                  variant={canAuto ? "ghost" : "default"}
                  size={canAuto ? "sm" : "default"}
                  onClick={() => onSubscribe(plan.id!, "MANUAL")}
                  disabled={pendingRenewalMode !== null}
                >
                  {pendingRenewalMode === "MANUAL" && <Loader2 className="size-4 animate-spin" />}
                  {canAuto ? "Pay once, renew manually" : "Subscribe"}
                </Button>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
