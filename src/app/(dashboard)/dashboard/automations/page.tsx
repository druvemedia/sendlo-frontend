"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AutomationsTable } from "@/features/automation/components/automations-table";
import { AutomationsGrid } from "@/features/automation/components/automations-grid";
import { useAutomations } from "@/hooks/automation/useAutomations";

export default function AutomationsPage() {
  const [view, setView] = useState<"table" | "grid">("table");
  // Same query key as AutomationsTable/AutomationsGrid below, so React Query
  // dedupes this into their fetch rather than adding a second request.
  const { data: automations } = useAutomations();
  // A table-vs-grid choice only pays off once there's enough to scan visually
  // vs. compare fields — at 0 or 1 automations it's a decision with no payoff,
  // right when a first-time creator is most sensitive to unnecessary choices.
  const showViewToggle = (automations?.length ?? 0) > 1;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Automations"
        description="Every keyword-triggered DM automation across your Instagram accounts."
        actions={
          <>
            {showViewToggle && (
              <Tabs value={view} onValueChange={(v) => setView(v as "table" | "grid")}>
                <TabsList>
                  <TabsTrigger value="table">
                    <List className="size-4" />
                  </TabsTrigger>
                  <TabsTrigger value="grid">
                    <LayoutGrid className="size-4" />
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            <Button render={<Link href="/dashboard/automations/new" />}>
              <Plus className="size-4" />
              Create automation
            </Button>
          </>
        }
      />

      {view === "table" || !showViewToggle ? <AutomationsTable /> : <AutomationsGrid />}
    </div>
  );
}
