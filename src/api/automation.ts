import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import { Automation, AutomationCreateInput, AutomationUpdateInput } from "@/types/automation";
import { BuilderOptions, Workflow, WorkflowPublishInput } from "@/types/workflow";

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

  publishWorkflow: (automationId: string, input: WorkflowPublishInput) =>
    apiRequest<Workflow>(BASE, `/automation/${automationId}/workflow`, { method: "POST", body: input }),

  getWorkflow: (automationId: string) => apiRequest<Workflow>(BASE, `/automation/${automationId}/workflow`),

  getMediaStatus: (mediaIds: string[]) => {
    const params = mediaIds.map((id) => `instagram_media_id=${encodeURIComponent(id)}`).join("&");
    return apiRequest<Record<string, Automation>>(BASE, `/automation/media-status?${params}`);
  },
};
