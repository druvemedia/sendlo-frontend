import type { StepConfig, StepType, WorkflowStepInput, WorkflowStepResponse } from "@/types/workflow";

// Client-only editing shape — `key` gives React a stable identity across
// reorders independent of `step_order`, which is derived from array position
// at analyze/publish time (see toWorkflowInput below).
export interface BuilderStep {
  key: string;
  step_type: StepType;
  is_active: boolean;
  config: StepConfig;
}

export function defaultConfigFor(stepType: StepType): StepConfig {
  switch (stepType) {
    case "SEND_DM":
      return { message_template: "", buttons: [] };
    case "PUBLIC_REPLY":
      return { message_template: "" };
    case "HIDE_COMMENT":
      return {};
    case "WAIT_FOR_MESSAGE":
      return { interaction_types: ["MESSAGE"], timeout_hours: 24 };
  }
}

export function newBuilderStep(stepType: StepType): BuilderStep {
  return {
    key: crypto.randomUUID(),
    step_type: stepType,
    is_active: true,
    config: defaultConfigFor(stepType),
  };
}

export function fromWorkflowSteps(steps: WorkflowStepResponse[]): BuilderStep[] {
  return steps
    .slice()
    .sort((a, b) => a.step_order - b.step_order)
    .map((s) => ({ key: crypto.randomUUID(), step_type: s.step_type, is_active: s.is_active, config: s.config }));
}

export function toWorkflowInput(steps: BuilderStep[]): WorkflowStepInput[] {
  return steps.map((s, i) => ({
    step_order: i,
    step_type: s.step_type,
    is_active: s.is_active,
    config: s.config,
  }));
}

export const STEP_TYPE_LABEL: Record<StepType, string> = {
  SEND_DM: "Send DM",
  PUBLIC_REPLY: "Public reply",
  HIDE_COMMENT: "Hide comment",
  WAIT_FOR_MESSAGE: "Wait for reply",
};
