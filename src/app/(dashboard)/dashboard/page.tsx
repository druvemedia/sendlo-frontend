import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsGrid } from "@/features/dashboard/components/stats-grid";
import { PerformanceChart } from "@/features/dashboard/components/performance-chart";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import { TopAutomationCard } from "@/features/dashboard/components/top-automation-card";
import { AutomationsTable } from "@/features/automation/components/automations-table";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Here's what's happening across your Instagram automations."
        actions={
          <Button render={<Link href="/dashboard/automations/new" />}>
            <Plus className="size-4" />
            Create automation
          </Button>
        }
      />

      <StatsGrid />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PerformanceChart />
        </div>
        <div className="flex flex-col gap-6">
          <TopAutomationCard />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent automations</CardTitle>
            <Button variant="ghost" size="sm" render={<Link href="/dashboard/automations" />}>
              View all
            </Button>
          </CardHeader>
          <CardContent>
            <AutomationsTable limit={5} />
          </CardContent>
        </Card>
        <RecentActivity />
      </div>
    </div>
  );
}
