import { automationApiClient } from "@/lib/api/automation-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type {
  AutomationTestInput,
  AutomationTestResult,
  BuilderOptions,
  Workflow,
  WorkflowAnalyzeResult,
  WorkflowPublishInput,
} from "@/types/workflow";

// One-to-one mirror of automation-service's workflow-engine routes — all
// under the existing /automation prefix, same capability gate as the 5 CRUD
// endpoints. See docs/WORKFLOW_ENGINE_INTEGRATION.md.
export const workflowService = {
  // Static metadata — cache aggressively, never hardcode these values.
  async getBuilderOptions(): Promise<BuilderOptions> {
    const { data } = await automationApiClient.get<ApiEnvelope<BuilderOptions>>("/automation/builder/options");
    return unwrap(data);
  },

  // Always 200 — validates + lints a draft without publishing it.
  async analyzeWorkflow(input: WorkflowPublishInput): Promise<WorkflowAnalyzeResult> {
    const { data } = await automationApiClient.post<ApiEnvelope<WorkflowAnalyzeResult>>(
      "/automation/workflow/analyze",
      input
    );
    return unwrap(data);
  },

  // Dry-run simulation — no cooldown/trigger-counter writes, no real Meta call.
  async testAutomation(input: AutomationTestInput): Promise<AutomationTestResult> {
    const { data } = await automationApiClient.post<ApiEnvelope<AutomationTestResult>>(
      "/automation/test",
      input
    );
    return unwrap(data);
  },

  // Publishing creates a new immutable version — an in-flight execution on
  // the prior version keeps running against its own snapshot.
  async publishWorkflow(automationId: string, input: WorkflowPublishInput): Promise<Workflow> {
    const { data } = await automationApiClient.post<ApiEnvelope<Workflow>>(
      `/automation/${automationId}/workflow`,
      input
    );
    return unwrap(data);
  },

  // 404 means either the automation isn't found/owned, or it simply has no
  // published workflow yet — both cases are "show the empty builder state,"
  // not an error (guide: WorkflowNotFound is indistinguishable from a real 404).
  async getWorkflow(automationId: string): Promise<Workflow> {
    const { data } = await automationApiClient.get<ApiEnvelope<Workflow>>(`/automation/${automationId}/workflow`);
    return unwrap(data);
  },
};
