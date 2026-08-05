"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { WorkflowBuilder } from "@/features/automation/components/workflow/workflow-builder";
import { useAutomation } from "@/hooks/automation/useAutomation";
import { ApiError } from "@/lib/api/envelope";

export default function AutomationWorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: automation, isLoading, isError, error, refetch } = useAutomation(id);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    );
  }

  if (isError) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <EmptyState
          icon={FileQuestion}
          title="This automation no longer exists"
          description="It may have been deleted from another session."
          action={<Button variant="outline" render={<Link href="/dashboard/automations" />}>Back to automations</Button>}
        />
      );
    }
    return <QueryErrorState error={error} onRetry={() => refetch()} />;
  }

  if (!automation) return null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Workflow — ${automation.keyword}`}
        description="Build a multi-step DM flow for this automation. It still works with just a single message if you never publish one."
        actions={
          <Button variant="outline" render={<Link href={`/dashboard/automations/${id}`} />}>
            <ArrowLeft className="size-3.5" />
            Back to automation
          </Button>
        }
      />
      <WorkflowBuilder automationId={id} instagramAccountId={automation.instagram_account_id} />
    </div>
  );
}
