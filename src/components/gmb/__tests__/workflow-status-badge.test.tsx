import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { WorkflowStatusBadge, workflowStatusLabel } from "@/components/gmb/workflow-status-badge";

describe("WorkflowStatusBadge", () => {
  it.each([
    ["GENERATED", "AI draft"],
    ["EDITED", "Edited"],
    ["APPROVED", "Approved"],
    ["PUBLISHED", "Published"],
    ["PUBLISH_FAILED", "Publish failed"],
    ["CONFLICT", "Conflicts with Google"],
  ])("%s → a text label (never colour-only)", (status, label) => {
    render(<WorkflowStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(workflowStatusLabel(status)).toBe(label);
  });

  it("an unrecognised status is shown as-is; null is 'Status unknown'; inherited keys don't resolve", () => {
    const { rerender } = render(<WorkflowStatusBadge status="SOMETHING_NEW" />);
    expect(screen.getByText("SOMETHING_NEW")).toBeInTheDocument();
    rerender(<WorkflowStatusBadge status={null} />);
    expect(screen.getByText("Status unknown")).toBeInTheDocument();
    rerender(<WorkflowStatusBadge status="constructor" />);
    expect(screen.getByText("constructor")).toBeInTheDocument();
  });
});
