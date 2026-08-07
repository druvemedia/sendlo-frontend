export type InstagramAccountType = "BUSINESS" | "MEDIA_CREATOR" | "PERSONAL";

export interface InstagramAccount {
  id: string; // UUID
  instagram_user_id: string;
  username: string | null;
  account_type: InstagramAccountType | null;
  name: string | null;
  profile_picture_url: string | null;
  followers_count: number | null;
  media_count: number | null;
  biography: string | null;
  website: string | null;
  profile_refreshed_at: string | null; // ISO 8601
  connected: boolean;
  token_expires_at: string | null;
  created_at: string;
}

export interface InstagramStatus {
  connected: boolean;
  username: string | null;
  account_type: string | null;
  token_valid: boolean;
  webhook_subscribed: boolean; // always mirrors `connected` — not an independent signal
}

export interface ConnectResponse {
  authorization_url: string;
}

export interface OAuthCallbackDenied {
  error: string;
  error_description: string | null;
}

export type OAuthCallbackResult = InstagramAccount | OAuthCallbackDenied | null;
