import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@/services/error";
import { CapabilityErrorPanel } from "@/components/shared/capability-error-panel";

/* Capability-gate 403s route to an action, never a raw "Forbidden". Sign-in is by code only, so none of them may
 * mention a password — PASSWORD_NOT_SET is the backend's old name for "no way to sign in". */

function gate(code: string) {
  return new ApiError(403, "Forbidden", [{ code, message: "server wording" }], null);
}

function renderPanel(code: string) {
  const onVerifyPhone = vi.fn();
  const view = render(<CapabilityErrorPanel error={gate(code)} onVerifyPhone={onVerifyPhone} onConnectInstagram={vi.fn()} />);
  return { onVerifyPhone, ...view };
}

describe("CapabilityErrorPanel", () => {
  it("PASSWORD_NOT_SET asks for a mobile number and opens the number dialog, never a password", async () => {
    const { onVerifyPhone, container } = renderPanel("PASSWORD_NOT_SET");
    expect(screen.getByText("Add your mobile number")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/password/i);
    await userEvent.click(screen.getByRole("button", { name: "Add mobile number" }));
    expect(onVerifyPhone).toHaveBeenCalledTimes(1);
  });

  it("PHONE_NOT_VERIFIED opens the same number dialog", async () => {
    const { onVerifyPhone } = renderPanel("PHONE_NOT_VERIFIED");
    await userEvent.click(screen.getByRole("button", { name: "Verify phone" }));
    expect(onVerifyPhone).toHaveBeenCalledTimes(1);
  });

  it("EMAIL_NOT_VERIFIED sends the owner to Settings → Security", () => {
    renderPanel("EMAIL_NOT_VERIFIED");
    expect(screen.getByRole("button", { name: "Go to Settings" })).toHaveAttribute("href", "/settings?tab=security");
  });
});
