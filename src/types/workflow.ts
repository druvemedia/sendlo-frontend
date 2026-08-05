// Mirrors automation-service's workflow engine exactly — see
// docs/WORKFLOW_ENGINE_INTEGRATION.md. Fully additive: an automation with no
// published workflow behaves exactly as before (single message_template DM).

export type StepType = "SEND_DM" | "PUBLIC_REPLY" | "HIDE_COMMENT" | "WAIT_FOR_MESSAGE";
export type InteractionType = "MESSAGE" | "POSTBACK";
export type WorkflowStatus = "ACTIVE" | "ARCHIVED";

export interface WorkflowButton {
  type: "web_url" | "postback";
  title: string; // required, <=20 chars, unique within the step
  url?: string; // required for web_url, must start with https://
  payload?: string; // required for postback, unique within the step
}

export interface SendDmStepConfig {
  message_template: string;
  link?: string;
  buttons?: WorkflowButton[]; // max 3
}
export interface PublicReplyStepConfig {
  message_template: string; // <= 2200 chars
}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- HIDE_COMMENT genuinely takes no config, per backend contract
export interface HideCommentStepConfig {}
export interface WaitForMessageStepConfig {
  interaction_types?: InteractionType[]; // default ["MESSAGE"]
  timeout_hours?: number; // default 24, must be > 0
}
export type StepConfig = SendDmStepConfig | PublicReplyStepConfig | HideCommentStepConfig | WaitForMessageStepConfig;

export interface WorkflowStepInput {
  step_order: number;
  step_type: StepType;
  is_active?: boolean; // default true
  config: StepConfig;
  condition?: Record<string, unknown> | null; // reserved, not interpreted by the engine yet — never build UI implying it works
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
  button_types: ("postback" | "web_url")[];
  interaction_types: InteractionType[];
  supported_variables: string[];
  limits: {
    max_buttons: number;
    max_button_title_length: number;
    max_public_reply_length: number;
  };
}

export interface WorkflowAnalyzeError {
  step: number | null; // matches a step's step_order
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
