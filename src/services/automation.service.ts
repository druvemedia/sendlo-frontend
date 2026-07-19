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
};
