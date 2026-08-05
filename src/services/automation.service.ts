import { automationApiClient } from "@/lib/api/automation-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type { Automation, AutomationCreateInput, AutomationUpdateInput } from "@/types/automation";

// One-to-one mirror of automation-service's /api/v1/automation/* routes — see
// backend integration guide §02 API Reference "automation-service". No mock
// branch: this is a fully-specified backend feature. Every route here also
// requires the capability gate (guide §01 §9) — a 403 with
// errors[0].code one of EMAIL_NOT_VERIFIED / PHONE_NOT_VERIFIED /
// PASSWORD_NOT_SET / INSTAGRAM_NOT_CONNECTED / INSTAGRAM_RECONNECT_REQUIRED
// means the capability check failed, not an ownership issue.
export const automationService = {
  async list(): Promise<Automation[]> {
    const { data } = await automationApiClient.get<ApiEnvelope<Automation[]>>("/automation");
    return unwrap(data);
  },

  async get(id: string): Promise<Automation> {
    const { data } = await automationApiClient.get<ApiEnvelope<Automation>>(`/automation/${id}`);
    return unwrap(data);
  },

  async create(payload: AutomationCreateInput): Promise<Automation> {
    const { data } = await automationApiClient.post<ApiEnvelope<Automation>>("/automation", payload);
    return unwrap(data);
  },

  async update(id: string, payload: AutomationUpdateInput): Promise<Automation> {
    const { data } = await automationApiClient.patch<ApiEnvelope<Automation>>(`/automation/${id}`, payload);
    return unwrap(data);
  },

  async remove(id: string): Promise<void> {
    await automationApiClient.delete(`/automation/${id}`);
  },

  // Bulk lookup for a media gallery page — call once per page/viewport with
  // every visible media id, never once per card (see
  // docs/WORKFLOW_ENGINE_INTEGRATION.md §3, "avoid an N+1 pattern"). Response
  // is a map keyed by instagram_media_id, containing only the ids that
  // actually have a SPECIFIC_MEDIA automation attached.
  async getMediaStatus(mediaIds: string[]): Promise<Record<string, Automation>> {
    const { data } = await automationApiClient.get<ApiEnvelope<Record<string, Automation>>>(
      "/automation/media-status",
      { params: { instagram_media_id: mediaIds } }
    );
    return unwrap(data);
  },
};
