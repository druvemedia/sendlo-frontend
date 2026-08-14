export type MatchType = "EXACT" | "CONTAINS" | "STARTS_WITH" | "ENDS_WITH" | "REGEX" | "ANY_COMMENT";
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
  // Read-only, server-derived — true iff the currently-published workflow has an active FOLLOW_GATE
  // step. Never settable via AutomationCreateInput/AutomationUpdateInput; changes only by
  // publishing/republishing a workflow with(out) an active FOLLOW_GATE step.
  follow_gate_enabled: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface AutomationCreateInput {
  instagram_account_id: string;
  keyword?: string; // required for every match_type EXCEPT "ANY_COMMENT" (backend defaults to "Any comment" if omitted)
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
