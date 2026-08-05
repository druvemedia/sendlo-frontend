// Backend not implemented yet — instagram.message_deliveries has zero API
// exposure to the frontend in any real service (frontend handbook
// §18-not-implemented.md §18.9). "/contacts" below is a placeholder shape,
// not a documented backend contract. Kept mocked, behind USE_MOCK_API, page
// is intentionally not linked from nav — future integration: replace once a
// real "who has this automation messaged" endpoint exists.
import { genericApiClient } from "@/lib/api/generic-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import { mockDelay } from "@/lib/mock-delay";
import { mockContacts } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { Contact } from "@/types/misc";

export const contactsService = {
  async list(): Promise<Contact[]> {
    if (USE_MOCK_API) return mockDelay(mockContacts);
    const { data } = await genericApiClient.get<ApiEnvelope<Contact[]>>("/contacts");
    return unwrap(data);
  },
};
