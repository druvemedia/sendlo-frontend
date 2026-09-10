import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReviewErrorState, ReviewEmptyState, ReviewLoading } from "@/components/reviews/review-states";
import { ApiError } from "@/services/error";

describe("review shared states", () => {
  it("ReviewLoading announces politely for AT", () => {
    render(<ReviewLoading rows={2} label="Loading businesses" />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading businesses/i);
  });

  it("ReviewErrorState renders a 404 as a 'not found in your account' empty state (no alert)", () => {
    render(<ReviewErrorState error={new ApiError(404, "nf", [{ code: "NOT_FOUND", message: "nf" }], null)} />);
    expect(screen.getByText(/not found in your account/i)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ReviewErrorState renders other errors as a retryable alert with the request id", () => {
    const onRetry = vi.fn();
    render(
      <ReviewErrorState
        error={new ApiError(500, "boom", [{ code: "INTERNAL_ERROR", message: "boom" }], "req-42")}
        onRetry={onRetry}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/server had a problem/i);
    expect(alert).toHaveTextContent(/req-42/);
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("ReviewEmptyState renders title, message and an action", () => {
    render(<ReviewEmptyState title="Nothing here" message="Add one" action={<button>Add</button>} />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });
});
