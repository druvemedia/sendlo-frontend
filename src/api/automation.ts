import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import { Automation, AutomationCreateInput, AutomationUpdateInput } from "@/types/automation";
import {
  AutomationTestInput,
  AutomationTestResult,
  BuilderOptions,
  Workflow,
  WorkflowAnalyzeResult,
  WorkflowPublishInput,
} from "@/types/workflow";

const BASE = env.automationApiUrl;

export const automation = {
  list: () => apiRequest<Automation[]>(BASE, "/automation"),

  create: (input: AutomationCreateInput) =>
    apiRequest<Automation>(BASE, "/automation", { method: "POST", body: input }),

  update: (id: string, input: AutomationUpdateInput) =>
    apiRequest<Automation>(BASE, `/automation/${id}`, { method: "PATCH", body: input }),

  // Soft delete — the backend sets deleted_at, doesn't physically remove the row, and frees up
  // the keyword for reuse on a new automation on the same account.
  delete: (id: string) => apiRequest<null>(BASE, `/automation/${id}`, { method: "DELETE" }),

  getBuilderOptions: () => apiRequest<BuilderOptions>(BASE, "/automation/builder/options"),

  // Always 200, even for an invalid/incomplete draft — validate-without-publishing preview.
  analyzeWorkflow: (input: WorkflowPublishInput) =>
    apiRequest<WorkflowAnalyzeResult>(BASE, "/automation/workflow/analyze", { method: "POST", body: input }),

  // Dry-run: matches a synthetic comment against the creator's real, already-published automations.
  // No side effects (no cooldown/trigger-counter writes, no real Meta call).
  testAutomation: (input: AutomationTestInput) =>
    apiRequest<AutomationTestResult>(BASE, "/automation/test", { method: "POST", body: input }),

  publishWorkflow: (automationId: string, input: WorkflowPublishInput) =>
    apiRequest<Workflow>(BASE, `/automation/${automationId}/workflow`, { method: "POST", body: input }),

  getWorkflow: (automationId: string) => apiRequest<Workflow>(BASE, `/automation/${automationId}/workflow`),

  getMediaStatus: (mediaIds: string[]) => {
    const params = mediaIds.map((id) => `instagram_media_id=${encodeURIComponent(id)}`).join("&");
    return apiRequest<Record<string, Automation>>(BASE, `/automation/media-status?${params}`);
  },
};
