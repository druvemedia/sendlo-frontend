"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Send,
  MessageCircle,
  Gamepad2,
  Hash,
  Sheet as SheetIcon,
  Zap,
  Workflow,
  Webhook,
  Camera,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { integrationsService } from "@/services/integrations.service";
import { timeAgo } from "@/lib/format";
import type { Integration } from "@/types/misc";

const ICONS: Record<string, typeof Send> = {
  instagram: Camera,
  telegram: Send,
  whatsapp: MessageCircle,
  discord: Gamepad2,
  slack: Hash,
  sheets: SheetIcon,
  zapier: Zap,
  make: Workflow,
  webhook: Webhook,
};

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const { data: integrations, isLoading } = useQuery({
    queryKey: ["integrations"],
    queryFn: integrationsService.list,
  });

  function toggleConnect(integration: Integration) {
    queryClient.setQueryData<Integration[]>(["integrations"], (old) =>
      old?.map((i) =>
        i.id === integration.id
          ? {
              ...i,
              status: i.status === "connected" ? "not_connected" : "connected",
              lastSync: i.status === "connected" ? undefined : new Date().toISOString(),
            }
          : i
      )
    );
    toast.success(
      integration.status === "connected" ? `${integration.name} disconnected` : `${integration.name} connected`
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Integrations" description="Connect Sendlo to the rest of your stack." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading &&
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-lg" />)}

        {integrations?.map((integration) => {
          const Icon = ICONS[integration.icon] ?? Zap;
          return (
            <Card key={integration.id}>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-accent">
                    <Icon className="size-5 text-accent-foreground" strokeWidth={1.75} />
                  </div>
                  <StatusBadge status={integration.status} />
                </div>
                <div>
                  <h3 className="font-heading text-sm font-semibold">{integration.name}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{integration.description}</p>
                </div>
                {integration.lastSync && (
                  <p className="text-[11px] text-muted-foreground/70">
                    Last sync {timeAgo(integration.lastSync)}
                  </p>
                )}
                <Button
                  variant={integration.status === "connected" ? "outline" : "default"}
                  size="sm"
                  onClick={() => toggleConnect(integration)}
                >
                  {integration.status === "connected" ? "Disconnect" : "Connect"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
