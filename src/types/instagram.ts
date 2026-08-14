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

// The eight possible `?instagram=failed&reason=...` values the backend's GET /oauth/callback redirect
// can carry — see docs/frontend-integration/02-api-reference.md.
export type InstagramConnectFailReason =
  | "denied"
  | "oauth_error"
  | "invalid_state"
  | "account_type_not_supported"
  | "token_exchange_failed"
  | "instagram_already_connected"
  | "account_limit_reached";

export interface CreatorMedia {
  id: string;
  instagram_account_id: string;
  platform: string; // "INSTAGRAM" today
  platform_media_id: string;
  caption: string | null;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | null;
  // "FEED" | "REELS" | "STORY" — check this, not media_type, to identify a Reel
  media_product_type: string | null;
  media_url: string | null;
  thumbnail_url: string | null;
  permalink: string | null;
  posted_at: string | null;
  like_count: number | null;
  comments_count: number | null;
  created_at: string;
}

export interface MediaSyncResult {
  synced_count: number;
  items: CreatorMedia[];
}

export interface MediaListResult {
  items: CreatorMedia[];
  total: number;
}
