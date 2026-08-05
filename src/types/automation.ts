// Mirrors automation-service exactly — see backend integration guide §03
// automation-service models. No "name", buttons, UTM, or per-automation stats
// field exists in this backend. Post-scoping (instagram_media_id/media_scope)
// was added alongside the workflow engine — see
// docs/WORKFLOW_ENGINE_INTEGRATION.md §3.

export type MatchType = "EXACT" | "CONTAINS" | "STARTS_WITH" | "ENDS_WITH" | "REGEX";
export type MediaScope = "ALL_MEDIA" | "SPECIFIC_MEDIA";

export interface Automation {
  id: string;
  user_id: string;
  instagram_account_id: string;
  trigger_type: string; // always "COMMENT" today
  keyword: string;
  match_type: MatchType;
  message_template: string;
  link: string | null;
  // instagram_media_id is CreatorMedia.platform_media_id — the same value
  // already available from GET /accounts/{id}/media, not a new lookup.
  // media_scope is server-derived from whether instagram_media_id was sent —
  // never a request field, never send it yourself.
  instagram_media_id: string | null;
  media_scope: MediaScope;
  // Read-only, additive — set once a workflow has been published for this
  // automation (docs/WORKFLOW_ENGINE_INTEGRATION.md). null/null means it still
  // runs on message_template/link alone (the legacy single-message path).
  workflow_id: string | null;
  workflow_version: number | null;
  enabled: boolean;
  priority: number;
  cooldown_seconds: number;
  max_triggers_per_user: number | null;
  dry_run: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface AutomationCreateInput {
  instagram_account_id: string;
  keyword: string;
  match_type?: MatchType; // default CONTAINS
  message_template: string;
  link?: string | null;
  // Presence (non-null) => automation becomes SPECIFIC_MEDIA, scoped to that
  // one post; omitted/null => ALL_MEDIA, the original account-wide behavior.
  instagram_media_id?: string | null;
  priority?: number; // default 0
  cooldown_seconds?: number; // default 0
  max_triggers_per_user?: number | null;
  dry_run?: boolean; // default false
}

// All optional — only send fields that changed. instagram_account_id is
// immutable after creation (not part of this type at all).
export interface AutomationUpdateInput {
  keyword?: string;
  match_type?: MatchType;
  message_template?: string;
  link?: string | null;
  instagram_media_id?: string | null;
  priority?: number;
  cooldown_seconds?: number;
  max_triggers_per_user?: number | null;
  dry_run?: boolean;
  enabled?: boolean;
}
