// Backend not implemented yet — AuthSecurityEvent is published on every
// security-relevant change but has zero consumers; there is no notifications
// table, no push service, no in-app feed data source anywhere in the real
// backend (frontend handbook §18-not-implemented.md §18.4). "/notifications"
// below is a placeholder shape only. Kept mocked, behind USE_MOCK_API, bell
// icon intentionally removed from the topbar — future integration: replace
// once a real notifications endpoint exists.
import { genericApiClient } from "@/lib/api/generic-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import { mockDelay } from "@/lib/mock-delay";
import { mockNotifications } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { AppNotification } from "@/types/misc";

export const notificationsService = {
  async list(): Promise<AppNotification[]> {
    if (USE_MOCK_API) return mockDelay(mockNotifications, 250);
    const { data } = await genericApiClient.get<ApiEnvelope<AppNotification[]>>("/notifications");
    return unwrap(data);
  },
};
