import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";
import { PostEditor } from "@/components/gmb/post-editor";
import type { GmbPost } from "@/types/gmb";

const P = `${GMB_BASE}/gmb/posts/post-1`;
const onDone = vi.fn();
const onCancel = vi.fn();

const seen = { raw: "", body: {} as Record<string, unknown>, calls: 0 };
function servePut(respond?: (b: Record<string, unknown>) => Response | Promise<Response>) {
  seen.raw = "";
  seen.body = {};
  seen.calls = 0;
  server.use(
    http.put(P, async ({ request }) => {
      seen.calls++;
      seen.raw = await request.text();
      seen.body = JSON.parse(seen.raw);
      return respond ? respond(seen.body) : HttpResponse.json(envelope(makePost({ workflow_status: "EDITED" })));
    }),
  );
}

function renderEditor(post: GmbPost = makePost()) {
  const utils = renderWithClient(<PostEditor post={post} onDone={onDone} onCancel={onCancel} />);
  utils.client.setQueryData(qk.gmbPost(post.id), post); // the edit hook checks the cached state
  return utils;
}

const title = () => screen.getByLabelText(/^title/i) as HTMLInputElement;
const body = () => screen.getByLabelText(/^post text/i) as HTMLTextAreaElement;
const ctaText = () => screen.getByLabelText(/^cta text/i) as HTMLInputElement;
const ctaType = () => screen.getByLabelText(/^button type/i) as HTMLSelectElement;
const ctaUrl = () => screen.queryByLabelText(/^button link/i) as HTMLInputElement | null;
const save = () => screen.getByRole("button", { name: /save edit|saving/i });

async function chooseType(value: string) {
  await userEvent.selectOptions(ctaType(), value);
}
async function typeUrl(value: string) {
  const input = ctaUrl()!;
  await userEvent.clear(input);
  await userEvent.type(input, value);
}

const ORDER_POST = () =>
  makePost({
    title: "Original title",
    body: "Original body text for the post.",
    cta_text: "Order now",
    edited_cta_action_type: "ORDER",
    edited_cta_url: "https://example.com/order",
  });

beforeEach(() => {
  onDone.mockClear();
  onCancel.mockClear();
  setAuthenticated();
});
afterEach(() => server.events.removeAllListeners());

describe("PostEditor — loading the complete current state", () => {
  it("starts from the ORIGINAL generated values (and 'No button') when the post was never edited", () => {
    renderEditor(makePost());
    expect(title()).toHaveValue("Original title");
    expect(body()).toHaveValue("Original body text for the post.");
    expect(ctaText()).toHaveValue("Order now");
    expect(ctaType()).toHaveValue("NONE");
    expect(ctaUrl()).toBeNull();
  });

  it("prefers edited_* over the originals, including the structured CTA", () => {
    renderEditor(
      makePost({ edited_title: "Edited title", edited_body: "Edited body text here.", edited_cta_text: "Book today", edited_cta_action_type: "BOOK", edited_cta_url: "https://x.example/book" }),
    );
    expect(title()).toHaveValue("Edited title");
    expect(body()).toHaveValue("Edited body text here.");
    expect(ctaText()).toHaveValue("Book today");
    expect(ctaType()).toHaveValue("BOOK");
    expect(ctaUrl()).toHaveValue("https://x.example/book");
  });

  it("NEVER loads from approved_* — those are a frozen snapshot", () => {
    const { container } = renderEditor(
      makePost({ workflow_status: "APPROVED", approved_title: "APPROVED-T", approved_body: "APPROVED-BODY-TEXT", approved_cta_text: "APPROVED-CTA", approved_cta_action_type: "SHOP", approved_cta_url: "https://approved.example" }),
    );
    expect(title()).toHaveValue("Original title");
    expect(body()).toHaveValue("Original body text for the post.");
    expect(ctaType()).toHaveValue("NONE");
    expect(container.innerHTML).not.toContain("APPROVED-");
    expect(container.innerHTML).not.toContain("approved.example");
  });
});

describe("PostEditor — full replacement: every save carries the complete state", () => {
  it("THE regression: changing ONLY the body still sends title, cta_text, cta_action_type and cta_url", async () => {
    servePut();
    renderEditor(ORDER_POST());
    fireEvent.change(body(), { target: { value: "A brand new body, long enough." } });
    await userEvent.click(save());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({
      title: "Original title",
      body: "A brand new body, long enough.",
      cta_text: "Order now",
      cta_action_type: "ORDER",
      cta_url: "https://example.com/order",
    });
  });

  it("changing only the title preserves body, cta_text and the structured CTA", async () => {
    servePut();
    renderEditor(ORDER_POST());
    fireEvent.change(title(), { target: { value: "New title" } });
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ title: "New title", body: "Original body text for the post.", cta_text: "Order now", cta_action_type: "ORDER", cta_url: "https://example.com/order" });
  });

  it("changing only the CTA text preserves everything else", async () => {
    servePut();
    renderEditor(ORDER_POST());
    fireEvent.change(ctaText(), { target: { value: "Order today" } });
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ title: "Original title", body: "Original body text for the post.", cta_text: "Order today", cta_action_type: "ORDER", cta_url: "https://example.com/order" });
  });

  it("every payload states all five fields; none is ever undefined (they are on the wire as value or null)", async () => {
    servePut();
    renderEditor(makePost({ title: null, cta_text: null }));
    await userEvent.click(save()); // unchanged save is allowed
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(Object.keys(seen.body).sort()).toEqual(["body", "cta_action_type", "cta_text", "cta_url", "title"]);
    expect(seen.body).toMatchObject({ title: null, cta_text: null, cta_action_type: null, cta_url: null });
    expect(seen.raw).not.toContain("undefined");
  });

  it("clearing a nullable field sends an explicit null for it (and only it)", async () => {
    servePut();
    renderEditor(ORDER_POST());
    await userEvent.clear(title());
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toEqual({ title: null, body: "Original body text for the post.", cta_text: "Order now", cta_action_type: "ORDER", cta_url: "https://example.com/order" });
  });

  it("clearing the CTA text sends cta_text: null and keeps the structured CTA", async () => {
    servePut();
    renderEditor(ORDER_POST());
    await userEvent.clear(ctaText());
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_text: null, cta_action_type: "ORDER", cta_url: "https://example.com/order" });
  });

  it("a successful save closes the editor via onDone", async () => {
    servePut();
    renderEditor();
    await userEvent.click(save());
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it("Save is disabled while saving and a double click sends ONE request", async () => {
    servePut(async () => {
      await delay(120);
      return HttpResponse.json(envelope(makePost({ workflow_status: "EDITED" })));
    });
    renderEditor();
    await userEvent.click(save());
    const busy = await screen.findByRole("button", { name: /saving/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(seen.calls).toBe(1);
  });

  it("Cancel closes without any request", async () => {
    servePut();
    renderEditor();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    expect(seen.calls).toBe(0);
  });
});

describe("PostEditor — structured CTA matrix", () => {
  it.each([
    ["BOOK", "https://example.com/book"],
    ["ORDER", "https://example.com/order"],
    ["SHOP", "https://example.com/shop"],
    ["LEARN_MORE", "http://example.com/learn"],
    ["SIGN_UP", "https://example.com/signup"],
  ] as const)("%s + a valid link → sent as type + link", async (type, url) => {
    servePut();
    renderEditor();
    await chooseType(type);
    await typeUrl(url);
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_action_type: type, cta_url: url });
  });

  it.each(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"] as const)("%s with NO link → inline error, nothing sent", async (type) => {
    servePut();
    renderEditor();
    await chooseType(type);
    expect(ctaUrl()).toBeInTheDocument();
    await userEvent.click(save());
    expect(await screen.findByText(/enter the link this button should open/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("ORDER with a non-http(s) scheme → rejected", async () => {
    servePut();
    renderEditor();
    await chooseType("ORDER");
    await typeUrl("ftp://example.com/order");
    await userEvent.click(save());
    expect(await screen.findByText(/must start with http:\/\/ or https:\/\//i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("a link over 2048 characters → rejected", async () => {
    servePut();
    renderEditor();
    await chooseType("BOOK");
    fireEvent.change(ctaUrl()!, { target: { value: "https://a.example/" + "x".repeat(2040) } });
    await userEvent.click(save());
    expect(await screen.findByText(/at most 2048 characters/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("CALL → no link field, sent as CALL with cta_url: null", async () => {
    servePut();
    renderEditor();
    await chooseType("CALL");
    expect(ctaUrl()).toBeNull();
    expect(screen.getByText(/dials this location.s phone number/i)).toBeInTheDocument();
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_action_type: "CALL", cta_url: null });
  });

  it("NONE → no link field, sent as null / null", async () => {
    servePut();
    renderEditor(makePost());
    expect(ctaType()).toHaveValue("NONE");
    expect(ctaUrl()).toBeNull();
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_action_type: null, cta_url: null });
  });

  it("ORDER → CALL clears the link IN FORM STATE (not just hidden): switching back shows an empty field, and the payload has cta_url: null", async () => {
    servePut();
    renderEditor(ORDER_POST());
    expect(ctaUrl()).toHaveValue("https://example.com/order");

    await chooseType("CALL");
    expect(ctaUrl()).toBeNull();
    await chooseType("ORDER"); // the stale link must NOT come back
    expect(ctaUrl()).toHaveValue("");

    await chooseType("CALL");
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_action_type: "CALL", cta_url: null });
    expect(seen.raw).not.toContain("example.com/order");
  });

  it("ORDER → NONE clears the link in form state; the payload is null / null", async () => {
    servePut();
    renderEditor(ORDER_POST());
    await chooseType("NONE");
    expect(ctaUrl()).toBeNull();
    await chooseType("BOOK"); // reveal the field again: it is empty
    expect(ctaUrl()).toHaveValue("");
    await chooseType("NONE");
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_action_type: null, cta_url: null });
    expect(seen.raw).not.toContain("example.com/order");
  });

  it("switching between link types keeps the typed link (no needless clearing)", async () => {
    servePut();
    renderEditor(ORDER_POST());
    await chooseType("BOOK");
    expect(ctaUrl()).toHaveValue("https://example.com/order");
  });

  it("clearing an existing structured CTA sends type: null and url: null (the intended way), not omission", async () => {
    servePut();
    renderEditor(ORDER_POST());
    await chooseType("NONE");
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.raw).toContain('"cta_action_type":null');
    expect(seen.raw).toContain('"cta_url":null');
  });

  it("offers exactly the six types plus 'No button' — no GET_OFFER", () => {
    renderEditor();
    const values = Array.from(ctaType().options).map((o) => o.value);
    expect(values).toEqual(["NONE", "BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"]);
    expect(values).not.toContain("GET_OFFER");
  });

  it("the free-text CTA text never influences the structured CTA (nothing is inferred)", async () => {
    servePut();
    renderEditor(makePost({ cta_text: "Call us today! Book now at https://x.example" }));
    expect(ctaType()).toHaveValue("NONE");
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ cta_text: "Call us today! Book now at https://x.example", cta_action_type: null, cta_url: null });
  });

  it("the link field has an accessible label and its error is announced", async () => {
    servePut();
    renderEditor();
    await chooseType("SHOP");
    await userEvent.click(save());
    const input = await screen.findByLabelText(/^button link/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/enter the link/i);
  });
});

describe("PostEditor — field validation", () => {
  it("body: too short → error, nothing sent", async () => {
    servePut();
    renderEditor();
    fireEvent.change(body(), { target: { value: "too short" } });
    await userEvent.click(save());
    expect(await screen.findByText(/write at least 10 characters/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("body: over 1500 characters is NOT rejected by the frontend — it is sent, and the backend decides", async () => {
    servePut();
    renderEditor();
    fireEvent.change(body(), { target: { value: "x".repeat(1501) } });
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(screen.queryByText(/at most \d+ characters/i)).not.toBeInTheDocument();
    expect((seen.body.body as string).length).toBe(1501);
  });

  it("body: a backend 422 for an over-long body is shown inline (the backend is the authority) and the text is kept", async () => {
    servePut(() =>
      HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.body", message: "Post text is too long (max 2000)", type: "string_too_long" }]), { status: 422 }),
    );
    renderEditor();
    fireEvent.change(body(), { target: { value: "z".repeat(2500) } });
    await userEvent.click(save());
    expect(await screen.findByText("Post text is too long (max 2000)")).toBeInTheDocument();
    expect(body()).toHaveValue("z".repeat(2500));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("the character counter is informational only (no '/ limit')", () => {
    renderEditor();
    expect(screen.getByText(/^\d+ characters$/)).toBeInTheDocument();
    expect(screen.queryByText(/\/ 1500/)).not.toBeInTheDocument();
  });

  it.each([
    ["a bell character", "Bell \u0007 character in here"],
    ["a tab", "Tab\tcharacter in here"],
    ["a line break", "Line one is here\nLine two is here"],
  ])("body containing %s is rejected client-side: a message is shown, nothing is sent, and the text is NOT stripped", async (_n, text) => {
    servePut();
    renderEditor();
    fireEvent.change(body(), { target: { value: text } });
    await userEvent.click(save());
    expect(await screen.findByText(/post can.t contain control characters/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
    expect(body()).toHaveValue(text); // shown to the owner as typed — never silently cleaned
    expect(onDone).not.toHaveBeenCalled();
  });

  it("body: once the control character is removed by the owner, it saves", async () => {
    servePut();
    renderEditor();
    fireEvent.change(body(), { target: { value: "Line one is here\nLine two is here" } });
    await userEvent.click(save());
    await screen.findByText(/post can.t contain control characters/i);
    fireEvent.change(body(), { target: { value: "Line one is here Line two is here" } });
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body.body).toBe("Line one is here Line two is here");
  });

  it("body with accents, emoji and punctuation is accepted and sent as typed", async () => {
    servePut();
    renderEditor();
    fireEvent.change(body(), { target: { value: "Café ☕ — crème brûlée, 50% off! 日本語" } });
    await userEvent.click(save());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body.body).toBe("Café ☕ — crème brûlée, 50% off! 日本語");
  });

  it("title: over 255 characters → error", async () => {
    servePut();
    renderEditor();
    fireEvent.change(title(), { target: { value: "t".repeat(256) } });
    await userEvent.click(save());
    expect(await screen.findByText(/title can be at most 255/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  // (A line break can't reach a single-line <input> at all — the browser strips it — so that case is covered at the schema level.)
  it.each([["a bell character", "Bad\u0007title"], ["a tab", "Bad\ttitle"]])(
    "title containing %s → error, nothing sent, text kept as typed",
    async (_n, text) => {
      servePut();
      renderEditor();
      fireEvent.change(title(), { target: { value: text } });
      await userEvent.click(save());
      expect(await screen.findByText(/title can.t contain control characters/i)).toBeInTheDocument();
      expect(seen.calls).toBe(0);
      expect(title()).toHaveValue(text);
    },
  );

  it.each([["a bell character", "Order\u0007now"], ["a tab", "Order\tnow"], ["a control character (U+0085)", "Order\u0085now"]])(
    "CTA text containing %s → error, nothing sent, text kept as typed",
    async (_n, text) => {
      servePut();
      renderEditor();
      fireEvent.change(ctaText(), { target: { value: text } });
      await userEvent.click(save());
      expect(await screen.findByText(/cta text can.t contain control characters/i)).toBeInTheDocument();
      expect(seen.calls).toBe(0);
      expect(ctaText()).toHaveValue(text);
    },
  );

  it("CTA text: over 255 characters → error", async () => {
    servePut();
    renderEditor();
    fireEvent.change(ctaText(), { target: { value: "c".repeat(256) } });
    await userEvent.click(save());
    expect(await screen.findByText(/cta text can be at most 255/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it("every field has an explicit label", () => {
    renderEditor();
    for (const name of [/^title/i, /^post text/i, /^cta text/i, /^button type/i]) expect(screen.getByLabelText(name)).toBeInTheDocument();
  });
});

describe("PostEditor — server errors keep the owner's work", () => {
  it("422 field-level → inline on that field, no banner, every typed value preserved", async () => {
    servePut(() =>
      HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.cta_url", message: "Link is not reachable", type: "value_error" }]), { status: 422 }),
    );
    renderEditor(ORDER_POST());
    fireEvent.change(body(), { target: { value: "My careful new body text." } });
    await userEvent.click(save());
    expect(await screen.findByText("Link is not reachable")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(body()).toHaveValue("My careful new body text.");
    expect(ctaUrl()).toHaveValue("https://example.com/order");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("422 service-level → banner with owner-facing copy, never the raw reason token; work preserved (GMB-HARDEN-2B: the real backend message is the prefixed form, mapped)", async () => {
    servePut(() =>
      HttpResponse.json(
        errorEnvelope("Invalid", [{ code: "VALIDATION_ERROR", message: "Invalid structured CTA (url_must_be_absent_for_call)" }]),
        { status: 422 },
      ),
    );
    renderEditor();
    fireEvent.change(body(), { target: { value: "My careful new body text." } });
    await userEvent.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("A Call button can't have a link — remove it and try again.");
    expect(screen.queryByText(/url_must_be_absent_for_call/i)).not.toBeInTheDocument();
    expect(body()).toHaveValue("My careful new body text.");
  });

  it("5xx, 429 and network failures each show friendly copy, keep the text, and are never auto-retried", async () => {
    let n = 0;
    servePut(() => {
      n++;
      if (n === 1) return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
      if (n === 2) return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      return HttpResponse.error();
    });
    renderEditor();
    fireEvent.change(body(), { target: { value: "Precious words that must survive." } });

    await userEvent.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    await userEvent.click(save());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/wait a moment/i));
    await userEvent.click(save());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/offline/i));
    await new Promise((r) => setTimeout(r, 100));
    expect(seen.calls).toBe(3); // exactly one request per explicit click
    expect(body()).toHaveValue("Precious words that must survive.");
  });
});
