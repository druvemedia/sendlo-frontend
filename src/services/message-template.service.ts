import { automationApiClient } from "@/lib/api/automation-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type {
  MessageTemplate,
  MessageTemplateCreateInput,
  MessageTemplateUpdateInput,
} from "@/types/message-template";

// One-to-one mirror of automation-service's /api/v1/message-templates/*
// routes — see INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §6. Not
// capability-gated, unlike /automation/* on the same service.
export const messageTemplateService = {
  async list(): Promise<MessageTemplate[]> {
    const { data } = await automationApiClient.get<ApiEnvelope<MessageTemplate[]>>("/message-templates");
    return unwrap(data);
  },

  async get(id: string): Promise<MessageTemplate> {
    const { data } = await automationApiClient.get<ApiEnvelope<MessageTemplate>>(`/message-templates/${id}`);
    return unwrap(data);
  },

  async create(payload: MessageTemplateCreateInput): Promise<MessageTemplate> {
    const { data } = await automationApiClient.post<ApiEnvelope<MessageTemplate>>("/message-templates", payload);
    return unwrap(data);
  },

  async update(id: string, payload: MessageTemplateUpdateInput): Promise<MessageTemplate> {
    const { data } = await automationApiClient.patch<ApiEnvelope<MessageTemplate>>(
      `/message-templates/${id}`,
      payload
    );
    return unwrap(data);
  },

  async remove(id: string): Promise<void> {
    await automationApiClient.delete(`/message-templates/${id}`);
  },
};
