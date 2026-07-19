// Mirrors automation-service exactly — see backend integration guide §03
// automation-service models. No "name", post-scoping, buttons, UTM, or
// per-automation stats field exists in this backend.

export type MatchType = "EXACT" | "CONTAINS" | "STARTS_WITH" | "ENDS_WITH" | "REGEX";

export interface Automation {
  id: string;
  user_id: string;
  instagram_account_id: string;
  trigger_type: string; // always "COMMENT" today
  keyword: string;
  match_type: MatchType;
  message_template: string;
  link: string | null;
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
  priority?: number;
  cooldown_seconds?: number;
  max_triggers_per_user?: number | null;
  dry_run?: boolean;
  enabled?: boolean;
}
