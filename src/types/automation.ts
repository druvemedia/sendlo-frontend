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
  instagram_media_id: string | null;
  media_scope: MediaScope;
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
  instagram_media_id?: string | null; // presence => SPECIFIC_MEDIA; omit/null => ALL_MEDIA
  priority?: number; // default 0
  cooldown_seconds?: number; // default 0
  max_triggers_per_user?: number | null;
  dry_run?: boolean; // default false
}

// All fields optional — only what's present in the body is changed (server-side `exclude_unset`).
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
