// Mirrors instagram-service exactly — see backend integration guide §03
// instagram-service models. No posts/media endpoint exists in this backend.

export type InstagramAccountType = "BUSINESS" | "MEDIA_CREATOR" | "PERSONAL" | null;

export interface InstagramAccount {
  id: string;
  instagram_user_id: string;
  facebook_page_id: string;
  username: string | null;
  account_type: InstagramAccountType;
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
