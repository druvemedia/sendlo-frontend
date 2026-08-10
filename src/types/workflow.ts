export type StepType = "SEND_DM" | "PUBLIC_REPLY" | "HIDE_COMMENT" | "WAIT_FOR_MESSAGE";
export type InteractionType = "MESSAGE" | "POSTBACK";
export type WorkflowStatus = "ACTIVE" | "ARCHIVED";

export interface WorkflowButton {
  type: "web_url" | "postback";
  title: string;
  url?: string;
  payload?: string;
}

export interface SendDmStepConfig {
  // Exactly one of these two must be set — either write the message inline, or reference a saved
  // MessageTemplate by id and let the backend resolve its content at analyze/publish time. See
  // docs/frontend-handbook/05-api-integration-guide.md "Message Templates" §.
  message_template?: string;
  template_id?: string;
  link?: string;
  buttons?: WorkflowButton[];
}

export interface PublicReplyStepConfig {
  message_template?: string;
  template_id?: string;
}

export type HideCommentStepConfig = Record<string, never>;

export interface WaitForMessageStepConfig {
  interaction_types?: InteractionType[];
  timeout_hours?: number;
}

export type StepConfig = SendDmStepConfig | PublicReplyStepConfig | HideCommentStepConfig | WaitForMessageStepConfig;

export interface WorkflowStepInput {
  step_order: number;
  step_type: StepType;
  is_active?: boolean;
  config: StepConfig;
  condition?: Record<string, unknown> | null;
}

export interface WorkflowStepResponse {
  id: string;
  step_order: number;
  step_type: StepType;
  is_active: boolean;
  config: StepConfig;
  condition: Record<string, unknown> | null;
}

export interface Workflow {
  id: string;
  automation_id: string;
  version: number;
  status: WorkflowStatus;
  created_at: string;
  steps: WorkflowStepResponse[];
}

export interface WorkflowPublishInput {
  steps: WorkflowStepInput[];
}

export interface BuilderOptions {
  step_types: StepType[];
  match_types: string[];
  button_types: string[];
  interaction_types: InteractionType[];
  supported_variables: string[];
  limits: {
    max_buttons: number;
    max_button_title_length: number;
    max_public_reply_length: number;
  };
}

export interface WorkflowAnalyzeError {
  step: number | null;
  field: string;
  message: string;
}

export interface WorkflowAnalyzeWarning {
  step: number | null;
  message: string;
}

export interface WorkflowAnalyzeResult {
  valid: boolean;
  errors: WorkflowAnalyzeError[];
  warnings: WorkflowAnalyzeWarning[];
  estimated_execution: { step_count: number; contains_wait: boolean };
}

export interface AutomationTestInput {
  instagram_account_id: string;
  comment_text: string;
  commenter_username?: string;
  media_id?: string;
}

export interface AutomationTestStepResult {
  step_order: number;
  step_type: StepType;
  rendered_message?: string;
  buttons?: WorkflowButton[];
  note?: string;
  timeout_hours?: number;
  interaction_types?: InteractionType[];
}

export interface AutomationTestResult {
  matched: boolean;
  automation_id: string | null;
  workflow_id: string | null;
  workflow_version?: number;
  note?: string;
  steps: AutomationTestStepResult[];
}
