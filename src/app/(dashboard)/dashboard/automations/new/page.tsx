"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { AutomationWizard } from "@/features/automation/components/automation-wizard";

// Reached either from "Create automation" (no params) or a media card's
// "Create automation" action (instagram_account_id + instagram_media_id
// pre-filled — see docs/WORKFLOW_ENGINE_INTEGRATION.md §3/§10). useSearchParams
// needs a Suspense boundary in the App Router.
export default function NewAutomationPage() {
  return (
    <Suspense>
      <NewAutomationPageContent />
    </Suspense>
  );
}

function NewAutomationPageContent() {
  const searchParams = useSearchParams();
  const initialAccountId = searchParams.get("instagram_account_id") ?? undefined;
  const initialMediaId = searchParams.get("instagram_media_id") ?? undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Create automation"
        description={
          initialMediaId
            ? "Set up a DM automation scoped to this post."
            : "Set up a new keyword-triggered DM in a few steps."
        }
      />
      <AutomationWizard initialAccountId={initialAccountId} initialMediaId={initialMediaId} />
    </div>
  );
}
