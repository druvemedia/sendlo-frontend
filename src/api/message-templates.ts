import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import { MessageTemplate, MessageTemplateCreateInput, MessageTemplateUpdateInput } from "@/types/message-template";

// automation-service — same origin as automation.ts, not capability-gated.
const BASE = env.automationApiUrl;

export const messageTemplates = {
  list: () => apiRequest<MessageTemplate[]>(BASE, "/message-templates"),

  get: (id: string) => apiRequest<MessageTemplate>(BASE, `/message-templates/${id}`),

  create: (input: MessageTemplateCreateInput) =>
    apiRequest<MessageTemplate>(BASE, "/message-templates", { method: "POST", body: input }),

  update: (id: string, input: MessageTemplateUpdateInput) =>
    apiRequest<MessageTemplate>(BASE, `/message-templates/${id}`, { method: "PATCH", body: input }),

  // Soft delete — the backend sets deleted_at, doesn't physically remove the row.
  delete: (id: string) => apiRequest<null>(BASE, `/message-templates/${id}`, { method: "DELETE" }),
};
