"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChangeIdentifierDialog } from "@/components/settings/change-identifier-dialog";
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

/** Adaptive by design — this is the one widget allowed to disappear once its job is done.
 * Merges what used to be two separate cards (a checklist and a scored overview) that tracked
 * mostly the same signals — there's only one setup journey, so there's only one card for it. */
export function SetupProgress() {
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

  function handleConnect() {
    connectInstagram.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  const rows = [
    { label: "Create workspace", passed: true, cta: null as React.ReactNode },
    { label: "Verify email", passed: user.email_verified, cta: null },
    {
      label: "Verify phone",
      passed: user.phone_verified,
      cta: (
        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setPhoneDialogOpen(true)}>
          Verify
        </Button>
      ),
    },
    {
      label: instagramNeedsReconnect ? "Instagram connection" : "Connect Instagram",
      passed: instagramConnected && !instagramNeedsReconnect,
      cta:
        !instagramConnected || instagramNeedsReconnect ? (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg"
            disabled={connectInstagram.isPending}
            onClick={handleConnect}
          >
            {instagramNeedsReconnect ? "Reconnect" : "Connect"}
          </Button>
        ) : null,
    },
    {
      label: "Create your first Auto Reply",
      passed: hasAutomation,
      cta: (
        <Button size="sm" className="rounded-lg" render={<Link href="/instagram/auto-replies/new" />}>
          Create
        </Button>
      ),
    },
  ];

  const passedCount = rows.filter((r) => r.passed).length;
  const score = Math.round((passedCount / rows.length) * 100);
  const allGood = score === 100;

  if (allGood) return null;

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Setup Progress</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">A few steps to get Sendlo fully running.</p>
        </div>
        <span className="shrink-0 text-[13px] font-medium tabular-nums">
          {score}% · {tierLabel(score)}
        </span>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
        <motion.div
          className="h-full rounded-full bg-primary"
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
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
              <span className={cn("text-[13.5px]", row.passed && "text-muted-foreground line-through")}>
                {row.label}
              </span>
            </div>
            {!row.passed && row.cta}
          </div>
        ))}
      </div>

      <ChangeIdentifierDialog channel="phone" open={phoneDialogOpen} onClose={() => setPhoneDialogOpen(false)} />
    </section>
  );
}
