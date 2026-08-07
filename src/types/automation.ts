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
