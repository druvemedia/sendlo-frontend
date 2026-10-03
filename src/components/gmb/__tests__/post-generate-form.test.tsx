import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostGenerateForm } from "@/components/gmb/post-generate-form";

const URL_ = `${GMB_BASE}/gmb/locations/loc-1/posts/generate`;
const onGenerated = vi.fn();
const onCancel = vi.fn();
const seen = { body: {} as Record<string, unknown>, raw: "", calls: 0 };

function serve(respond?: () => Response | Promise<Response>) {
  seen.body = {};
  seen.raw = "";
  seen.calls = 0;
  server.use(
    http.post(URL_, async ({ request }) => {
      seen.calls++;
      seen.raw = await request.text();
      seen.body = JSON.parse(seen.raw);
      return respond ? respond() : HttpResponse.json(envelope(makePost({ id: "post-new" })));
    }),
  );
}

const type = () => screen.getByLabelText(/^post type/i) as HTMLSelectElement;
const submit = () => screen.getByRole("button", { name: /generate post|generating/i });
const render = () => renderWithClient(<PostGenerateForm locationId="loc-1" onGenerated={onGenerated} onCancel={onCancel} />);

beforeEach(() => {
  onGenerated.mockClear();
  onCancel.mockClear();
  setAuthenticated();
});
afterEach(() => server.events.removeAllListeners());

describe("PostGenerateForm", () => {
  it("UPDATE generates with just post_type when nothing else is filled in, then hands the new post to onGenerated", async () => {
    serve();
    render();
    expect(type()).toHaveValue("UPDATE");
    expect(screen.queryByLabelText(/offer details/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/event details/i)).not.toBeInTheDocument();
    await userEvent.click(submit());
    await waitFor(() => expect(onGenerated).toHaveBeenCalledTimes(1));
    expect(seen.body).toEqual({ post_type: "UPDATE" });
    expect(onGenerated.mock.calls[0][0].id).toBe("post-new");
  });

  it("sends the optional fields the owner filled in, trimmed", async () => {
    serve();
    render();
    await userEvent.type(screen.getByLabelText(/^topic/i), "  New autumn menu ");
    await userEvent.type(screen.getByLabelText(/^details/i), "Pumpkin spice");
    await userEvent.type(screen.getByLabelText(/^cta text/i), "Try it today");
    await userEvent.click(submit());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ post_type: "UPDATE", topic: "New autumn menu", details: "Pumpkin spice", cta_text: "Try it today" });
  });

  it("OFFER requires non-empty offer_details: empty and whitespace-only are rejected, nothing is sent", async () => {
    serve();
    render();
    await userEvent.selectOptions(type(), "OFFER");
    expect(screen.getByLabelText(/offer details/i)).toBeInTheDocument();
    await userEvent.click(submit());
    expect(await screen.findByText(/describe the offer/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/offer details/i), "   ");
    await userEvent.click(submit());
    expect(await screen.findByText(/describe the offer/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("OFFER with details is sent with offer_details", async () => {
    serve();
    render();
    await userEvent.selectOptions(type(), "OFFER");
    await userEvent.type(screen.getByLabelText(/offer details/i), " 20% off pastries ");
    await userEvent.click(submit());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ post_type: "OFFER", offer_details: "20% off pastries" });
  });

  it("EVENT requires non-empty event_details, then sends it", async () => {
    serve();
    render();
    await userEvent.selectOptions(type(), "EVENT");
    await userEvent.click(submit());
    expect(await screen.findByText(/describe the event/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
    await userEvent.type(screen.getByLabelText(/event details/i), "Latte art night, Friday");
    await userEvent.click(submit());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ post_type: "EVENT", event_details: "Latte art night, Friday" });
  });

  it("switching type drops the other type's text: OFFER text is not sent with an EVENT or UPDATE", async () => {
    serve();
    render();
    await userEvent.selectOptions(type(), "OFFER");
    await userEvent.type(screen.getByLabelText(/offer details/i), "20% off");
    await userEvent.selectOptions(type(), "UPDATE");
    await userEvent.click(submit());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ post_type: "UPDATE" });
    expect(seen.raw).not.toContain("20% off");
  });

  it("OFFER and EVENT carry a notice that they can't be published yet (publishing is not implied)", async () => {
    render();
    await userEvent.selectOptions(type(), "OFFER");
    expect(screen.getByRole("note")).toHaveTextContent(/can.t publish them to google yet/i);
    await userEvent.selectOptions(type(), "UPDATE");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("is disabled while generating; a double click sends one request", async () => {
    serve(async () => {
      await delay(120);
      return HttpResponse.json(envelope(makePost({ id: "post-new" })));
    });
    render();
    await userEvent.click(submit());
    const busy = await screen.findByRole("button", { name: /generating/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await waitFor(() => expect(onGenerated).toHaveBeenCalled());
    expect(seen.calls).toBe(1);
  });

  it("422 (field-level) shows on the field; 422 (service-level) as a banner with owner-facing copy; 429 as rate-limit copy — none auto-retried (GMB-HARDEN-2B: the real backend message, mapped)", async () => {
    let n = 0;
    serve(() => {
      n++;
      if (n === 1) return HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.topic", message: "Topic is not allowed", type: "x" }]), { status: 422 });
      if (n === 2) return HttpResponse.json(errorEnvelope("Invalid", [{ code: "VALIDATION_ERROR", message: "offer_details is required when post_type is OFFER" }]), { status: 422 });
      return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
    });
    render();
    await userEvent.type(screen.getByLabelText(/^topic/i), "Nope");
    await userEvent.click(submit());
    expect(await screen.findByText("Topic is not allowed")).toBeInTheDocument();
    await userEvent.click(submit());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Describe the offer so the AI has something to work with."));
    await userEvent.click(submit());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/wait a moment/i));
    await new Promise((r) => setTimeout(r, 120));
    expect(seen.calls).toBe(3);
    expect(onGenerated).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^topic/i)).toHaveValue("Nope");
  });

  it("Cancel closes without a request", async () => {
    serve();
    render();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    expect(seen.calls).toBe(0);
  });
});

describe("PostGenerateForm — GMB-12G-4 manual topic relevance", () => {
  const unrelated = () =>
    server.use(
      http.post(URL_, () =>
        HttpResponse.json(
          errorEnvelope("This topic doesn't appear to be related to your business, so no post was generated. Choose a topic your customers would expect from your business, or add the service in Sendlo first", [
            { code: "VALIDATION_ERROR", message: "This topic doesn't appear to be related to your business, so no post was generated. Choose a topic your customers would expect from your business, or add the service in Sendlo first", block_reason: "TOPIC_UNRELATED" },
          ]),
          { status: 422 },
        ),
      ),
    );

  it("TOPIC_UNRELATED shows the dedicated, encouraging copy — never the raw code — and keeps the input", async () => {
    unrelated();
    render();
    await userEvent.type(screen.getByLabelText(/^topic/i), "How to learn Python");
    await userEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "This topic doesn't appear to relate to this business. Try a topic connected to your services, customers, seasonal advice, or business expertise.",
    );
    expect(document.body.textContent).not.toContain("TOPIC_UNRELATED");
    expect(screen.getByLabelText(/^topic/i)).toHaveValue("How to learn Python");
    expect(onGenerated).not.toHaveBeenCalled();
  });

  it("a 422 without a block reason keeps its existing generic copy", async () => {
    server.use(
      http.post(URL_, () =>
        HttpResponse.json(errorEnvelope("Validation failed", [{ code: "VALIDATION_ERROR", message: "something internal" }]), {
          status: 422,
        }),
      ),
    );
    render();
    await userEvent.click(submit());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Some details weren't accepted. Please review and try again.");
    expect(alert).not.toHaveTextContent(/relate to this business/i);
  });
});
