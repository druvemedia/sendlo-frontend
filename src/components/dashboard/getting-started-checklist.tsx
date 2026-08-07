"use client";

import { Check, Circle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/auth/useMe";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { cn } from "@/lib/utils";

/** Adaptive by design — this is the one widget allowed to disappear once its job is done. */
export function GettingStartedChecklist() {
  const { data: user, isLoading: userLoading } = useMe();
  const { data: igStatus, isLoading: igLoading } = useInstagramStatus();
  const { data: automations } = useAutomations();
  const connectInstagram = useConnectInstagram();

  if (userLoading || igLoading || !user) return null;

  const instagramConnected = Boolean(igStatus?.connected);
  const hasAutomation = Boolean(automations?.length);
  const complete = user.email_verified && instagramConnected && hasAutomation;

  if (complete) return null;

  const items = [
    { label: "Create Workspace", done: true, cta: null as React.ReactNode },
    { label: "Verify email", done: user.email_verified, cta: null },
    {
      label: "Connect Instagram",
      done: instagramConnected,
      cta: (
        <Button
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
          Connect
        </Button>
      ),
    },
    {
      label: "Create your first Auto Reply",
      done: hasAutomation,
      cta: (
        <Badge variant="outline" className="text-muted-foreground">
          Planned
        </Badge>
      ),
    },
  ];

  return (
    <section className="rounded-2xl border border-primary/20 bg-accent/40 p-5">
      <h2 className="text-[15px] font-semibold tracking-tight">Getting started</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">A few steps to get Sendlo fully running.</p>

      <div className="mt-4 space-y-1">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between rounded-lg px-2 py-2">
            <div className="flex items-center gap-2.5">
              {item.done ? (
                <Check className="size-4 text-success" strokeWidth={2.5} />
              ) : (
                <Circle className="size-4 text-muted-foreground/50" />
              )}
              <span className={cn("text-[13.5px]", item.done && "text-muted-foreground line-through")}>
                {item.label}
              </span>
            </div>
            {!item.done && item.cta}
          </div>
        ))}
      </div>
    </section>
  );
}
