"use client";

import { toast } from "sonner";
import { Megaphone, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export default function CampaignsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Campaigns"
        description="Group automations into a campaign to track combined performance."
        actions={
          <Button onClick={() => toast("Campaign builder is coming soon.")}>
            <Plus className="size-4" />
            New campaign
          </Button>
        }
      />

      <EmptyState
        icon={Megaphone}
        title="No campaigns yet"
        description="Bundle related automations into a campaign to see combined reach, messages, and conversions in one place."
        action={
          <Button variant="outline" onClick={() => toast("Campaign builder is coming soon.")}>
            Create your first campaign
          </Button>
        }
      />
    </div>
  );
}
