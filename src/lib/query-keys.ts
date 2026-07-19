// Central query-key registry. Guide §04 §3.1.
export const qk = {
  me: ["auth", "me"] as const,
  sessions: ["auth", "sessions"] as const,
  loginHistory: ["auth", "login-history"] as const,
  instagramStatus: ["instagram", "status"] as const,
  instagramAccounts: ["instagram", "accounts"] as const,
  automations: ["automation", "list"] as const,
  automation: (id: string) => ["automation", "detail", id] as const,
};
