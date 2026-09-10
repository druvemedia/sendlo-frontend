import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { REVIEW_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/review-test-utils";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }) }));

import { BusinessForm } from "@/components/reviews/business-form";

beforeEach(() => {
  push.mockClear();
  setAuthenticated();
});

describe("BusinessForm (O-02)", () => {
  it("creates a business and routes to the workspace", async () => {
    let sent: unknown;
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(envelope({ id: "b1", name: "Acme Salon", is_active: true }));
      }),
    );
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);

    await userEvent.type(screen.getByLabelText(/business name/i), "Acme Salon");
    await userEvent.type(screen.getByLabelText(/^description/i), "A salon");
    await userEvent.click(screen.getByRole("button", { name: /create business/i }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/reviews?business=b1"));
    expect(sent).toEqual({ name: "Acme Salon", description: "A salon" });
  });

  it("client-validates the required name before calling the API", async () => {
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);
    await userEvent.click(screen.getByRole("button", { name: /create business/i }));
    expect(await screen.findByText(/give the business a name/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("exposes the GAP-5 niche gap as a plain text field — no fabricated dropdown", () => {
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);
    expect(screen.getByText(/BACKEND GAP-5/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/niche id/i)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("rejects a malformed niche ID client-side", async () => {
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);
    await userEvent.type(screen.getByLabelText(/business name/i), "X");
    await userEvent.type(screen.getByLabelText(/niche id/i), "not-a-uuid");
    await userEvent.click(screen.getByRole("button", { name: /create business/i }));
    expect(await screen.findByText(/valid niche id/i)).toBeInTheDocument();
  });

  it("maps a 422 onto the field", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses`, () =>
        HttpResponse.json(
          errorEnvelope("Validation failed", [{ field: "body.name", message: "That name is taken", type: "value_error" }]),
          { status: 422 },
        ),
      ),
    );
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);
    await userEvent.type(screen.getByLabelText(/business name/i), "Dupe");
    await userEvent.click(screen.getByRole("button", { name: /create business/i }));
    expect(await screen.findByText(/that name is taken/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a banner (not a field error) for a non-422 failure", async () => {
    server.use(
      http.post(`${REVIEW_BASE}/review/businesses`, () =>
        HttpResponse.json(errorEnvelope("nope", [{ code: "INTERNAL_ERROR", message: "nope" }]), { status: 500 }),
      ),
    );
    renderWithClient(<BusinessForm mode="create" onCancelHref="/reviews" />);
    await userEvent.type(screen.getByLabelText(/business name/i), "X");
    await userEvent.click(screen.getByRole("button", { name: /create business/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
  });

  it("edit mode PATCHes only changed fields and disables save until dirty", async () => {
    let patched: unknown;
    server.use(
      http.patch(`${REVIEW_BASE}/review/businesses/b1`, async ({ request }) => {
        patched = await request.json();
        return HttpResponse.json(envelope({ id: "b1", name: "Renamed", is_active: true }));
      }),
    );
    renderWithClient(
      <BusinessForm
        mode="edit"
        business={{
          id: "b1",
          name: "Acme",
          description: null,
          niche: null,
          niche_id: null,
          is_active: true,
          created_at: "",
          updated_at: "",
        }}
        onCancelHref="/reviews?business=b1"
      />,
    );
    const save = screen.getByRole("button", { name: /save changes/i });
    expect(save).toBeDisabled();
    const name = screen.getByLabelText(/business name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Renamed");
    expect(save).toBeEnabled();
    await userEvent.click(save);
    await waitFor(() => expect(patched).toEqual({ name: "Renamed" }));
  });
});
