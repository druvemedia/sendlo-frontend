// Mirrors instagram-service exactly — see INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md.
// OAuth migrated from Facebook Login for Business to Instagram Login (Business
// Login for Instagram) — no Facebook Page selection step, and no
// facebook_page_id on the account response anymore.

export type InstagramAccountType = "BUSINESS" | "MEDIA_CREATOR" | "PERSONAL" | null;

export interface InstagramAccount {
  id: string;
  instagram_user_id: string;
  username: string | null;
  account_type: InstagramAccountType;
  // Profile fields — best-effort/null-safe, Meta doesn't guarantee every field
  // on every response. Never treat any of these as required for the UI.
  name: string | null;
  profile_picture_url: string | null;
  followers_count: number | null;
  media_count: number | null;
  biography: string | null;
  website: string | null;
  profile_refreshed_at: string | null;
  connected: boolean;
  token_expires_at: string | null;
  created_at: string;
}

export interface InstagramStatus {
  connected: boolean;
  username: string | null;
  account_type: string | null;
  token_valid: boolean;
  webhook_subscribed: boolean;
}

export interface ConnectResponse {
  authorization_url: string;
}

// GET /oauth/callback is unauthenticated and always returns HTTP 200 — every
// branch must be discriminated by `data`/`message`, never by status code.
export type OAuthCallbackResult =
  | { kind: "success"; account: InstagramAccount }
  | { kind: "denied"; error: string; error_description: string | null }
  | { kind: "failed"; message: string };
