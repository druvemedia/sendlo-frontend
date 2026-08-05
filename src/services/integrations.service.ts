// Backend not implemented yet — no third-party integrations (Zapier, Slack,
// WhatsApp, etc.) or outbound-webhook concept exists in any real service; the
// only "webhook" in this backend is inbound (Meta calling Sendlo), never
// Sendlo calling a customer's URL (frontend handbook §18-not-implemented.md
// §18.11). "/integrations" below is a placeholder shape only. Kept mocked,
// behind USE_MOCK_API, page intentionally not linked from nav — future
// integration: replace once a real integrations/outbound-webhooks service exists.
import { genericApiClient } from "@/lib/api/generic-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import { mockDelay } from "@/lib/mock-delay";
import { mockIntegrations } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { Integration } from "@/types/misc";

export const integrationsService = {
  async list(): Promise<Integration[]> {
    if (USE_MOCK_API) return mockDelay(mockIntegrations);
    const { data } = await genericApiClient.get<ApiEnvelope<Integration[]>>("/integrations");
    return unwrap(data);
  },
};
