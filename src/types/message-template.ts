// Mirrors automation-service's new /message-templates routes exactly — see
// INSTAGRAM_AND_AUTOMATION_SERVICE_UPDATES.md §6. Not capability-gated: a
// creator can draft templates before finishing Instagram connection. Not yet
// wired to Automation — there is no template_id field on Automation, so this
// is a standalone library, not a "pick a saved template" selector.

export type MessageTemplateType = "DM" | "PUBLIC_REPLY" | "GENERIC";

export interface MessageTemplate {
  id: string;
  user_id: string;
  name: string;
  type: MessageTemplateType;
  content: string;
  // Server-computed from `content` — read-only, never send this field.
  variables: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface MessageTemplateCreateInput {
  name: string;
  type?: MessageTemplateType; // defaults to GENERIC
  content: string;
}

// All optional — only send what changed.
export interface MessageTemplateUpdateInput {
  name?: string;
  type?: MessageTemplateType;
  content?: string;
}

// The only five tokens the backend accepts in `content` — any other
// {{token}} is rejected at create/update time with a 422 naming it.
export const MESSAGE_TEMPLATE_VARIABLES = [
  "{{username}}",
  "{{comment}}",
  "{{keyword}}",
  "{{link}}",
  "{{creator_name}}",
] as const;
