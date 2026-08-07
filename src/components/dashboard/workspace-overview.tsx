"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Circle, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerifyPhoneDialog } from "@/components/instagram/verify-phone-dialog";
import { useMe } from "@/hooks/auth/useMe";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { cn } from "@/lib/utils";

function tierLabel(score: number) {
  if (score >= 100) return "Excellent";
  if (score >= 75) return "Looking Good";
  if (score >= 50) return "Needs Attention";
  return "Let's Get Started";
}

export function WorkspaceOverview() {
  const { data: user, isLoading: userLoading } = useMe();
  const { data: igStatus, isLoading: igLoading } = useInstagramStatus();
  const { data: automations } = useAutomations();
  const connectInstagram = useConnectInstagram();
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);

  if (userLoading || igLoading || !user) {
    return (
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
        <div className="mt-4 h-2 w-full animate-pulse rounded-full bg-secondary" />
        <div className="mt-5 space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-lg bg-secondary" />
          ))}
        </div>
      </section>
    );
  }

  const instagramConnected = Boolean(igStatus?.connected);
  const instagramNeedsReconnect = instagramConnected && igStatus?.token_valid === false;
  const hasAutomation = Boolean(automations?.length);

  const rows = [
    { label: "Email verified", passed: user.email_verified, cta: null as React.ReactNode },
    {
      label: "Phone verified",
      passed: user.phone_verified,
      cta: (
        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setPhoneDialogOpen(true)}>
          Verify
        </Button>
      ),
    },
    {
      label: instagramNeedsReconnect ? "Instagram connection" : "Instagram connected",
      passed: instagramConnected && !instagramNeedsReconnect,
      cta:
        !instagramConnected || instagramNeedsReconnect ? (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={connectInstagram.isPending}
            onClick={() =>
              connectInstagram.mutate(undefined, {
                onSuccess: ({ authorization_url }) => {
                  window.location.href = authorization_url;
                },
              })
            }
          >
            {instagramNeedsReconnect ? "Reconnect" : "Connect"}
          </Button>
        ) : null,
    },
    { label: "Auto Reply active", passed: hasAutomation, cta: null },
  ];

  const passedCount = rows.filter((r) => r.passed).length;
  const score = Math.round((passedCount / rows.length) * 100);
  const allGood = score === 100;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">Workspace Overview</h2>
        {allGood && (
          <span className="flex items-center gap-1 text-xs font-medium text-success">
            <PartyPopper className="size-3.5" />
            Everything looks great
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
          <motion.div
            className={cn("h-full rounded-full", allGood ? "bg-success" : "bg-primary")}
            initial={{ width: 0 }}
            animate={{ width: `${score}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
        </div>
        <span className="w-32 shrink-0 text-right text-[13px] font-medium tabular-nums">
          {score}% · {tierLabel(score)}
        </span>
      </div>

      <div className="mt-5 divide-y divide-border">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between py-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full",
                  row.passed ? "bg-success/15 text-success" : "bg-secondary text-muted-foreground/50"
                )}
              >
                {row.passed ? <Check className="size-3" strokeWidth={3} /> : <Circle className="size-2.5" />}
              </span>
              <span className="text-[13.5px]">{row.label}</span>
            </div>
            {!row.passed && row.cta}
          </div>
        ))}
      </div>

      <VerifyPhoneDialog open={phoneDialogOpen} onClose={() => setPhoneDialogOpen(false)} />
    </section>
  );
}
