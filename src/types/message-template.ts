export type MessageTemplateType = "DM" | "PUBLIC_REPLY" | "GENERIC";

export interface MessageTemplate {
  id: string;
  user_id: string;
  name: string;
  type: MessageTemplateType;
  content: string;
  variables: string[]; // server-computed from `content` — read-only, never send in a request
  version: number;
  created_at: string;
  updated_at: string;
}

export interface MessageTemplateCreateInput {
  name: string;
  type?: MessageTemplateType; // default GENERIC
  content: string;
}

export interface MessageTemplateUpdateInput {
  name?: string;
  type?: MessageTemplateType;
  content?: string;
}
