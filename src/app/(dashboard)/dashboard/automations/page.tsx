"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AutomationsTable } from "@/features/automation/components/automations-table";
import { AutomationsGrid } from "@/features/automation/components/automations-grid";

export default function AutomationsPage() {
  const [view, setView] = useState<"table" | "grid">("table");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Automations"
        description="Every keyword-triggered DM automation across your Instagram accounts."
        actions={
          <>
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
            <Button render={<Link href="/dashboard/automations/new" />}>
              <Plus className="size-4" />
              Create automation
            </Button>
          </>
        }
      />

      {view === "table" ? <AutomationsTable /> : <AutomationsGrid />}
    </div>
  );
}
