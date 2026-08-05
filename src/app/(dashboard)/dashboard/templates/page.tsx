"use client";

import { useState } from "react";
import { MessageSquareText, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { TemplateCard } from "@/features/templates/components/template-card";
import { TemplateFormDialog } from "@/features/templates/components/template-form-dialog";
import { useMessageTemplates } from "@/hooks/automation/useMessageTemplates";

// Message templates (automation-service, /message-templates) — a standalone,
// reusable text library, not yet wired to Automation.message_template (no
// template_id field exists there). See
// INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §6.
export default function TemplatesPage() {
  const { data: templates, isLoading, isError, error, refetch } = useMessageTemplates();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Message Templates"
        description="Draft message text you can reuse across your automations."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Create template
          </Button>
        }
      />

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-lg" />
          ))}
        </div>
      )}

      {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && templates?.length === 0 && (
        <EmptyState
          icon={MessageSquareText}
          title="No templates yet"
          description="Create a template you can reuse across your automations and DMs."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Create template
            </Button>
          }
        />
      )}

      {!isLoading && templates && templates.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => (
            <TemplateCard key={template.id} template={template} />
          ))}
        </div>
      )}

      <TemplateFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
