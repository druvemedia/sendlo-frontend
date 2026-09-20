import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { WorkflowStatusBadge, workflowStatusLabel } from "@/components/gmb/workflow-status-badge";

describe("WorkflowStatusBadge — Local Post status", () => {
  it("PUBLISH_UNKNOWN has its own text label (never colour-only) distinct from PUBLISH_FAILED", () => {
    render(<WorkflowStatusBadge status="PUBLISH_UNKNOWN" />);
    expect(screen.getByText("Publish outcome unknown")).toBeInTheDocument();
    expect(workflowStatusLabel("PUBLISH_UNKNOWN")).not.toBe(workflowStatusLabel("PUBLISH_FAILED"));
  });
});
