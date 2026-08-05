// Mirrors instagram-service's new /accounts/{id}/media* and /media/{id}
// routes exactly — see INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §5.

export type MediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
export type MediaProductType = "FEED" | "REELS" | "STORY";

export interface CreatorMedia {
  id: string;
  instagram_account_id: string;
  platform: string; // "INSTAGRAM" today
  platform_media_id: string;
  caption: string | null;
  media_type: MediaType | null;
  // To identify a Reel, check media_product_type === "REELS" — media_type
  // never distinguishes a Reel from a regular video post.
  media_product_type: MediaProductType | null;
  media_url: string | null;
  thumbnail_url: string | null;
  permalink: string | null;
  posted_at: string | null;
  like_count: number | null;
  comments_count: number | null;
  created_at: string; // when Sendlo synced it, not when it was posted
}

export interface MediaSyncResult {
  synced_count: number; // 0 is a normal result once everything is synced
  items: CreatorMedia[];
}

// The one paginated list endpoint in the entire product — real offset-based
// pagination, unlike every other unpaginated list.
export interface MediaListResult {
  items: CreatorMedia[];
  total: number;
}
