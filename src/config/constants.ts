export const APP_NAME = "Sendlo";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://api.sendlo.com/v1";

export const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

export const AUTH_TOKEN_KEY = "sendlo_access_token";
export const REFRESH_TOKEN_KEY = "sendlo_refresh_token";

export const PLAN_LIMITS = {
  free: { messages: 500, automations: 2, accounts: 1 },
  starter: { messages: 5000, automations: 10, accounts: 3 },
  pro: { messages: 25000, automations: 50, accounts: 10 },
  business: { messages: 100000, automations: -1, accounts: -1 },
} as const;
