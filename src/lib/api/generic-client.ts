import { createServiceClient } from "@/lib/api/create-client";
import { API_BASE_URL } from "@/config/constants";

// Shared client for the domains with no dedicated backend service yet
// (dashboard stats, contacts, notifications, integrations, templates — see
// frontend handbook §18-not-implemented.md / §00 §3.6). Every one of these
// services keeps a USE_MOCK_API branch that never reaches this client; once a
// given domain gets a real microservice, replace this with that service's own
// createServiceClient(...) instance, same as auth/instagram/automation/payment.
export const genericApiClient = createServiceClient(API_BASE_URL);
