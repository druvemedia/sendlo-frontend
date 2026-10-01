import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { ServicesManager } from "@/components/gmb/services-manager";
import type { GmbOwnerService, GmbServicesView } from "@/types/gmb";

const VIEW_URL = `${GMB_BASE}/gmb/locations/loc-1/services`;
const CREATE_URL = `${GMB_BASE}/gmb/locations/loc-1/owner-services`;
const itemUrl = (id: string) => `${GMB_BASE}/gmb/owner-services/${id}`;

function owner(over: Partial<GmbOwnerService> = {}): GmbOwnerService {
  return { id: "svc-1", name: "Facial", description: null, active: true, created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z", ...over };
}

const VIEW: GmbServicesView = {
  items: [
    { name: "Facial", description: "Gentle cleanse", source: "OWNER", eligible_for_auto: true, owner_service: owner({ description: "Gentle cleanse" }) },
    { name: "Hair Coloring", description: "Root touch-ups", source: "BOTH", eligible_for_auto: true, owner_service: owner({ id: "svc-2", name: "hair coloring" }) },
    { name: "Haircut", description: null, source: "GOOGLE", eligible_for_auto: true, owner_service: null },
    { name: "Nail Art", description: null, source: "OWNER", eligible_for_auto: false, owner_service: owner({ id: "svc-3", name: "Nail Art", active: false }) },
  ],
  eligible_for_auto_count: 3,
  owner_services_count: 3,
  owner_services_limit: 100,
};

let viewCalls = 0;
beforeEach(() => {
  setAuthenticated();
  viewCalls = 0;
  server.use(http.get(VIEW_URL, () => { viewCalls += 1; return HttpResponse.json(envelope(VIEW)); }));
});
afterEach(() => server.events.removeAllListeners());

async function open() {
  const utils = renderWithClient(<ServicesManager locationId="loc-1" />);
  await screen.findByRole("list", { name: /services/i });
  return utils;
}

const row = (name: string) => screen.getByText(name, { selector: "p" }).closest("li") as HTMLElement;

describe("ServicesManager — merged display", () => {
  it("shows every source with its label, counts, and stacked rows (no table)", async () => {
    await open();
    expect(within(row("Facial")).getByText("Added by you")).toBeInTheDocument();
    expect(within(row("Hair Coloring")).getByText("Google + added by you")).toBeInTheDocument();
    expect(within(row("Haircut")).getByText("From your Google Business Profile")).toBeInTheDocument();
    expect(within(row("Nail Art")).getByText(/inactive — not used for posts/i)).toBeInTheDocument();
    expect(screen.getByText(/3 available for automatic topics · 3 of 100 added in sendlo/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("keeps Google-only services read-only", async () => {
    await open();
    expect(within(row("Haircut")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row("Facial")).getByRole("button", { name: "Edit Facial" })).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    server.use(http.get(VIEW_URL, () => HttpResponse.json(envelope({ ...VIEW, items: [], eligible_for_auto_count: 0, owner_services_count: 0 }))));
    renderWithClient(<ServicesManager locationId="loc-1" />);
    expect(await screen.findByText(/no services yet/i)).toBeInTheDocument();
  });
});

describe("ServicesManager — owner edits", () => {
  it("adds one service and refreshes the merged view", async () => {
    let body: unknown = null;
    server.use(http.post(CREATE_URL, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope({ created: [owner({ id: "svc-9", name: "Hair Spa" })], skipped: [] }));
    }));
    await open();
    await userEvent.type(screen.getByLabelText("Service name", { selector: "#gmb-svc-new-name" }), "Hair Spa");
    await userEvent.click(screen.getByRole("button", { name: "Add service" }));
    await waitFor(() => expect(body).toEqual({ items: [{ name: "Hair Spa", description: null }] }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added 1 service.");
    await waitFor(() => expect(viewCalls).toBe(2));
  });

  it("pastes a list: blank lines ignored, duplicates skipped and reported", async () => {
    let body: { items: { name: string }[] } | null = null;
    server.use(http.post(CREATE_URL, async ({ request }) => {
      body = (await request.json()) as { items: { name: string }[] };
      return HttpResponse.json(envelope({ created: [owner({ id: "a", name: "Hair Spa" })], skipped: [{ name: "Facial", reason: "DUPLICATE" }] }));
    }));
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Paste a list" }));
    await userEvent.type(screen.getByLabelText(/services, one per line/i), "Hair Spa{enter}{enter}hair spa{enter}Facial");
    await userEvent.click(screen.getByRole("button", { name: "Add services" }));
    await waitFor(() => expect(body).toEqual({ items: [{ name: "Hair Spa" }, { name: "Facial" }] }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added 1 service. Skipped 2 already in your list: hair spa, Facial.");
  });

  it("refuses an over-long pasted name without sending anything", async () => {
    let posted = false;
    server.use(http.post(CREATE_URL, () => { posted = true; return HttpResponse.json(envelope({ created: [], skipped: [] })); }));
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Paste a list" }));
    await userEvent.click(screen.getByLabelText(/services, one per line/i));
    await userEvent.paste("x".repeat(256));
    await userEvent.click(screen.getByRole("button", { name: "Add services" }));
    expect(await screen.findByText(/at most 255 characters/i)).toBeInTheDocument();
    expect(posted).toBe(false);
  });

  it("edits, deactivates and deletes an owner service", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    const record = async ({ request }: { request: Request }) => {
      calls.push({ method: request.method, url: request.url, body: request.method === "PATCH" ? await request.json() : null });
      return HttpResponse.json(envelope(request.method === "DELETE" ? null : owner()));
    };
    server.use(http.patch(itemUrl("svc-1"), record), http.delete(itemUrl("svc-1"), record));
    await open();

    await userEvent.click(screen.getByRole("button", { name: "Edit Facial" }));
    const name = screen.getByLabelText("Service name", { selector: "#gmb-svc-edit-svc-1-name" });
    await userEvent.clear(name);
    await userEvent.type(name, "Deep Facial");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "PATCH", body: { name: "Deep Facial", description: "Gentle cleanse" } }));

    await userEvent.click(await screen.findByRole("button", { name: "Deactivate Facial" }));
    await waitFor(() => expect(calls[1]).toMatchObject({ method: "PATCH", body: { active: false } }));

    await userEvent.click(screen.getByRole("button", { name: "Delete Facial" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls[2]).toMatchObject({ method: "DELETE" }));
  });

  it("shows owner-safe copy for a server rejection, never the raw backend text", async () => {
    server.use(http.post(CREATE_URL, () => HttpResponse.json(
      errorEnvelope("Validation failed", [{ message: "A location can have at most 100 services in Sendlo (100 already added, 1 new in this request)" }]),
      { status: 422 },
    )));
    await open();
    await userEvent.type(screen.getByLabelText("Service name", { selector: "#gmb-svc-new-name" }), "One more");
    await userEvent.click(screen.getByRole("button", { name: "Add service" }));
    expect(await screen.findByText(/some details weren't accepted/i)).toBeInTheDocument();
    expect(screen.queryByText(/already added, 1 new/i)).not.toBeInTheDocument();
  });

  it("checks the per-location limit before sending a pasted list", async () => {
    let posted = false;
    server.use(
      http.get(VIEW_URL, () => HttpResponse.json(envelope({ ...VIEW, owner_services_count: 99 }))),
      http.post(CREATE_URL, () => { posted = true; return HttpResponse.json(envelope({ created: [], skipped: [] })); }),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Paste a list" }));
    await userEvent.type(screen.getByLabelText(/services, one per line/i), "Facial{enter}Hair Spa{enter}Pedicure");
    await userEvent.click(screen.getByRole("button", { name: "Add services" }));
    // "Facial" already exists (skipped server-side), so 2 new > 1 remaining
    expect(await screen.findByText(/you can add 1 more service — the limit is 100/i)).toBeInTheDocument();
    expect(posted).toBe(false);
  });

  it("disables single add at the limit", async () => {
    server.use(http.get(VIEW_URL, () => HttpResponse.json(envelope({ ...VIEW, owner_services_count: 100 }))));
    await open();
    expect(screen.getByRole("button", { name: "Add service" })).toBeDisabled();
    expect(screen.getByText(/you have reached the limit of 100 services/i)).toBeInTheDocument();
  });
});
