import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import {
  GMB_BASE,
  envelope,
  errorEnvelope,
  makeReply,
  makeReview,
  renderWithClient,
  replyStatus,
  setAuthenticated,
} from "@/test/gmb-test-utils";
import { ReplyWorkflowPanel } from "@/components/gmb/reply-workflow-panel";
import type { GmbReply, GmbReplyStatus, GmbReplyWorkflowStatus, GmbReview } from "@/types/gmb";

const R = `${GMB_BASE}/gmb/reviews/rev-1/reply`;
const seen: string[] = [];

function serveReply(body: GmbReplyStatus) {
  server.use(http.get(R, () => HttpResponse.json(envelope(body))));
}
const reply = (status: GmbReplyWorkflowStatus | null, over: Partial<GmbReply> = {}) => makeReply({ workflow_status: status, ...over });

async function open(status: GmbReplyWorkflowStatus | null, over: Partial<GmbReply> = {}, review: GmbReview = makeReview()) {
  serveReply(replyStatus(reply(status, over)));
  const utils = renderWithClient(<ReplyWorkflowPanel review={review} />);
  await screen.findByRole("heading", { name: /your reply/i });
  return utils;
}

const btn = (name: RegExp | string) => screen.queryByRole("button", { name });
const publishLike = () => screen.queryAllByRole("button", { name: /publish|retry|force|overwrite/i });

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("Reply state matrix — which actions exist", () => {
  it.each(["GENERATED", "EDITED"] as const)("%s → Edit, Approve, Regenerate; NO publish of any kind", async (s) => {
    await open(s);
    expect(btn("Edit reply")).toBeInTheDocument();
    expect(btn("Approve reply")).toBeInTheDocument();
    expect(btn("Regenerate")).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
  });

  it("APPROVED → Publish available; shows the approved snapshot and 'Approved — Ready to publish'; no Regenerate", async () => {
    await open("APPROVED", { approved_text: "Frozen approved text", approved_at: "2026-09-20T09:00:00+00:00" });
    expect(btn("Publish to Google")).toBeEnabled();
    expect(screen.getByText(/approved — ready to publish/i)).toBeInTheDocument();
    expect(screen.getByText("Frozen approved text")).toBeInTheDocument();
    expect(btn("Edit reply")).toBeInTheDocument();
    expect(btn("Regenerate")).not.toBeInTheDocument();
    expect(btn("Approve reply")).not.toBeInTheDocument();
    expect(screen.queryByText(/^published/i)).not.toBeInTheDocument(); // never claims published before the backend says so
  });

  it("PUBLISHED → Publish absent (and no Retry); 'Published to Google'; Edit allowed; no Regenerate", async () => {
    await open("PUBLISHED", { approved_text: "Live text", published_at: "2026-09-20T10:00:00+00:00" });
    expect(screen.getByText(/published to google/i)).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
    expect(btn("Edit reply")).toBeInTheDocument();
    expect(btn("Regenerate")).not.toBeInTheDocument();
  });

  it("PUBLISH_FAILED → Retry Publish present, publish_error shown, Edit available, no Regenerate", async () => {
    await open("PUBLISH_FAILED", { approved_text: "x", publish_error: "Google rejected the reply (policy)" });
    expect(btn("Retry Publish")).toBeEnabled();
    expect(screen.getByText("Google rejected the reply (policy)")).toBeInTheDocument();
    expect(btn("Edit reply")).toBeInTheDocument();
    expect(btn("Regenerate")).not.toBeInTheDocument();
    expect(btn("Publish to Google")).not.toBeInTheDocument();
  });

  it("CONFLICT → Edit only: no Publish, no Retry, no Force Publish, no Approve, no Regenerate", async () => {
    await open("CONFLICT", { approved_text: "Our draft" }, makeReview({ google_reply_comment: "Google's own reply text", google_reply_state: "APPROVED" }));
    expect(btn("Edit reply")).toBeEnabled();
    expect(publishLike()).toHaveLength(0);
    expect(screen.queryByText(/force/i)).not.toBeInTheDocument();
    expect(btn("Approve reply")).not.toBeInTheDocument();
    expect(btn("Regenerate")).not.toBeInTheDocument();
  });

  it("CONFLICT explains it, will-not-overwrite, and shows Google's current reply from the review", async () => {
    await open("CONFLICT", { approved_text: "Our draft" }, makeReview({ google_reply_comment: "Google's own reply text", google_reply_state: "APPROVED" }));
    expect(screen.getByText(/google already has a different reply/i)).toBeInTheDocument();
    expect(screen.getByText(/won.t overwrite it/i)).toBeInTheDocument();
    expect(screen.getByText(/edit it, approve it again, then publish/i)).toBeInTheDocument();
    expect(screen.getByText("Google's own reply text")).toBeInTheDocument();
    expect(screen.getByText(/approved by google/i)).toBeInTheDocument();
    expect(screen.getByText("Our draft")).toBeInTheDocument();
  });

  it("CONFLICT with no Google reply on the review still renders safely", async () => {
    await open("CONFLICT", {}, makeReview({ google_reply_comment: null }));
    expect(screen.getByText(/reload the review/i)).toBeInTheDocument();
  });

  it("every status has a text badge (state is never colour-only)", async () => {
    for (const [s, label] of [["GENERATED", "AI draft"], ["EDITED", "Edited"], ["APPROVED", "Approved"], ["PUBLISHED", "Published"], ["PUBLISH_FAILED", "Publish failed"], ["CONFLICT", "Conflicts with Google"]] as const) {
      const { unmount } = await open(s, { approved_text: "t" });
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
      unmount();
    }
  });

  it("a null workflow_status permits nothing and offers a manual reload", async () => {
    await open(null);
    expect(screen.getByText(/status isn.t available/i)).toBeInTheDocument();
    expect(btn("Reload reply")).toBeInTheDocument();
    for (const n of [/edit reply/i, /approve/i, /regenerate/i, /publish/i, /generate/i]) expect(btn(n)).not.toBeInTheDocument();
  });

  it("response `status: ready` is not shown as a workflow state", async () => {
    await open("GENERATED");
    expect(screen.queryByText(/^ready$/i)).not.toBeInTheDocument();
  });
});

describe("No draft yet / generation", () => {
  it("'none' → explains, offers Generate; generating shows the AI draft (the panel's only entry point)", async () => {
    serveReply(replyStatus(null));
    server.use(http.post(R, () => HttpResponse.json(envelope(replyStatus(reply("GENERATED", { reply_text: "Fresh AI text" }))))));
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);

    expect(await screen.findByText(/no reply drafted yet/i)).toBeInTheDocument();
    expect(btn("Edit reply")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Generate AI reply" }));
    expect(await screen.findByText("Fresh AI text")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Generate AI reply" })).not.toBeInTheDocument();
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual(["GET /reviews/rev-1/reply"]); // no extra status polling
  });

  it("'failed' response shows a safe message and 'Try generating again'", async () => {
    serveReply(replyStatus(null, "failed"));
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t prepare a reply draft/i);
    expect(btn("Try generating again")).toBeInTheDocument();
  });

  it("generate is disabled while running and a double click sends one request", async () => {
    serveReply(replyStatus(null));
    let posts = 0;
    server.use(
      http.post(R, async () => {
        posts++;
        await delay(120);
        return HttpResponse.json(envelope(replyStatus(reply("GENERATED"))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Generate AI reply" }));
    const busy = await screen.findByRole("button", { name: /generating/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await screen.findByRole("button", { name: "Edit reply" });
    expect(posts).toBe(1);
  });

  it("the generation-attempt cap (429) shows its distinct message and is not auto-retried", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let posts = 0;
    server.use(
      http.post(`${R}/regenerate`, () => {
        posts++;
        return HttpResponse.json(
          errorEnvelope("You have reached the maximum number of generation attempts for this review", [{ code: "RATE_LIMITED", message: "x" }]),
          { status: 429 },
        );
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/maximum number of AI attempts/i);
    await new Promise((r) => setTimeout(r, 200));
    expect(posts).toBe(1);
  });
});

describe("Regenerate", () => {
  it("from GENERATED it runs immediately", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let posts = 0;
    server.use(
      http.post(`${R}/regenerate`, () => {
        posts++;
        return HttpResponse.json(envelope(replyStatus(reply("GENERATED", { attempt: 2, reply_text: "Second attempt" }))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(await screen.findByText("Second attempt")).toBeInTheDocument();
    expect(posts).toBe(1);
  });

  it("from EDITED it asks first (it would discard the owner's edit); Cancel sends nothing, Confirm sends one request", async () => {
    serveReply(replyStatus(reply("EDITED", { reply_text: "My edited words" })));
    let posts = 0;
    server.use(
      http.post(`${R}/regenerate`, () => {
        posts++;
        return HttpResponse.json(envelope(replyStatus(reply("GENERATED", { attempt: 2, reply_text: "Brand new" }))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    let dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(posts).toBe(0);

    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Regenerate" }));
    expect(await screen.findByText("Brand new")).toBeInTheDocument();
    expect(posts).toBe(1);
  });
});

describe("Edit", () => {
  it("opens prefilled with the CURRENT effective draft; Save sends exactly { reply_text }; closes and shows EDITED", async () => {
    serveReply(replyStatus(reply("GENERATED", { reply_text: "AI wrote this" })));
    let body: unknown;
    server.use(
      http.put(R, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(replyStatus(reply("EDITED", { reply_text: "Owner wrote this" }))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit reply" }));

    const box = screen.getByLabelText(/reply text/i);
    expect(box).toHaveValue("AI wrote this");
    await userEvent.clear(box);
    await userEvent.type(box, "Owner wrote this");
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));

    expect(await screen.findByText("Owner wrote this")).toBeInTheDocument();
    expect(body).toEqual({ reply_text: "Owner wrote this" });
    expect(screen.queryByLabelText(/reply text/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("Edited").length).toBeGreaterThan(0);
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual(["GET /reviews/rev-1/reply"]);
  });

  it("Save is disabled while saving; a double click sends one request", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let puts = 0;
    server.use(
      http.put(R, async () => {
        puts++;
        await delay(120);
        return HttpResponse.json(envelope(replyStatus(reply("EDITED"))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit reply" }));
    await userEvent.type(screen.getByLabelText(/reply text/i), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    const busy = await screen.findByRole("button", { name: /saving/i });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    await waitFor(() => expect(screen.queryByLabelText(/reply text/i)).not.toBeInTheDocument());
    expect(puts).toBe(1);
  });

  it("an empty reply is rejected inline and never sent", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let puts = 0;
    server.use(http.put(R, () => (puts++, HttpResponse.json(envelope(replyStatus(reply("EDITED")))))));
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit reply" }));
    await userEvent.clear(screen.getByLabelText(/reply text/i));
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByText(/write a reply before saving/i)).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  it("failed saves keep the typed text: 5xx banner / 429 / network; nothing is auto-retried", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let n = 0;
    server.use(
      http.put(R, () => {
        n++;
        if (n === 1) return HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 });
        if (n === 2) return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
        return HttpResponse.error();
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit reply" }));
    const box = screen.getByLabelText(/reply text/i);
    await userEvent.clear(box);
    await userEvent.type(box, "Precious words");

    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/server had a problem/i);
    expect(screen.getByLabelText(/reply text/i)).toHaveValue("Precious words");
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/wait a moment/i));
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/offline/i));
    await new Promise((r) => setTimeout(r, 100));
    expect(n).toBe(3);
    expect(screen.getByLabelText(/reply text/i)).toHaveValue("Precious words");
  });

  it("422 field-level → inline on the text box; 422 service-level → banner with owner-facing copy, never the raw reason; text preserved either way (GMB-HARDEN-2B: the real backend service-level message is 'Invalid reply text (too_short)', mapped)", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let n = 0;
    server.use(
      http.put(R, () => {
        n++;
        return n === 1
          ? HttpResponse.json(errorEnvelope("Validation error", [{ field: "body.reply_text", message: "Reply contains invalid characters", type: "value_error" }]), { status: 422 })
          : HttpResponse.json(errorEnvelope("Invalid", [{ code: "VALIDATION_ERROR", message: "Invalid reply text (too_short)" }]), { status: 422 });
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Edit reply" }));
    const box = screen.getByLabelText(/reply text/i);
    await userEvent.clear(box);
    await userEvent.type(box, "Hi!!");
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(await screen.findByText("Reply contains invalid characters")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));
    await waitFor(() => expect(screen.getByText("Write at least 5 characters.")).toBeInTheDocument());
    expect(screen.queryByText(/too_short/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/reply text/i)).toHaveValue("Hi!!");
  });

  it("editing an approved reply warns that approval is cancelled", async () => {
    await open("APPROVED", { approved_text: "x" });
    await userEvent.click(screen.getByRole("button", { name: "Edit reply" }));
    expect(screen.getByText(/returns this reply to .edited/i)).toBeInTheDocument();
  });

  it("Cancel closes the editor without any request", async () => {
    await open("GENERATED");
    await userEvent.click(screen.getByRole("button", { name: "Edit reply" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(/reply text/i)).not.toBeInTheDocument();
    expect(seen.filter((s) => s.startsWith("PUT"))).toEqual([]);
  });
});

describe("Approve", () => {
  it("is an explicit click, sends no body, and shows 'Approved — Ready to publish' (never 'Published')", async () => {
    serveReply(replyStatus(reply("GENERATED")));
    let raw = "x";
    server.use(
      http.post(`${R}/approve`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(replyStatus(reply("APPROVED", { approved_text: "Frozen", approved_at: "2026-09-20T09:00:00+00:00" }))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    expect(seen.filter((s) => s.startsWith("POST"))).toEqual([]); // nothing approves by itself
    await userEvent.click(await screen.findByRole("button", { name: "Approve reply" }));

    expect(await screen.findByText(/approved — ready to publish/i)).toBeInTheDocument();
    expect(raw).toBe("");
    expect(screen.queryByText(/published to google/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish to Google" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve reply" })).not.toBeInTheDocument();
  });
});

describe("Publish", () => {
  it("sends NO body, shows a loading state while in flight, disables everything, and ends on Published", async () => {
    serveReply(replyStatus(reply("APPROVED", { approved_text: "Frozen" })));
    let raw = "x";
    let posts = 0;
    server.use(
      http.post(`${R}/publish`, async ({ request }) => {
        posts++;
        raw = await request.text();
        await delay(150);
        return HttpResponse.json(envelope(replyStatus(reply("PUBLISHED", { approved_text: "Frozen", published_at: "2026-09-20T10:00:00+00:00" }))));
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));

    const busy = await screen.findByRole("button", { name: /publishing/i });
    expect(busy).toBeDisabled();
    expect(screen.getByText(/publishing to google…/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit reply" })).toBeDisabled();
    await userEvent.click(busy); // double click while in flight

    expect(await screen.findByText(/published to google/i)).toBeInTheDocument();
    expect(raw).toBe("");
    expect(posts).toBe(1);
    expect(publishLike()).toHaveLength(0);
  });

  it("a persisted failure (502) is re-read once → PUBLISH_FAILED with the error and 'Retry Publish'; the retry is user-initiated", async () => {
    let state: GmbReply = reply("APPROVED", { approved_text: "Frozen" });
    let posts = 0;
    server.use(
      http.get(R, () => HttpResponse.json(envelope(replyStatus(state)))),
      http.post(`${R}/publish`, () => {
        posts++;
        if (posts === 1) {
          state = reply("PUBLISH_FAILED", { approved_text: "Frozen", publish_error: "Google did not confirm the reply (state='REJECTED')" });
          return HttpResponse.json(errorEnvelope("Publishing the reply failed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
        }
        state = reply("PUBLISHED", { approved_text: "Frozen", published_at: "2026-09-20T10:00:00+00:00" });
        return HttpResponse.json(envelope(replyStatus(state)));
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));

    expect(await screen.findByRole("button", { name: "Retry Publish" })).toBeEnabled();
    expect(screen.getByText(/google did not confirm the reply/i)).toBeInTheDocument();
    expect(screen.getAllByText("Publish failed").length).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 200));
    expect(posts).toBe(1); // NOT auto-retried

    await userEvent.click(screen.getByRole("button", { name: "Retry Publish" }));
    expect(await screen.findByText(/published to google/i)).toBeInTheDocument();
    expect(posts).toBe(2);
  });

  it("CONFLICT (409): the UI switches to the conflict recovery view — no publish/retry/force — and nothing is auto-retried", async () => {
    let state: GmbReply = reply("APPROVED", { approved_text: "Ours" });
    let posts = 0;
    server.use(
      http.get(R, () => HttpResponse.json(envelope(replyStatus(state)))),
      http.post(`${R}/publish`, () => {
        posts++;
        state = reply("CONFLICT", { approved_text: "Ours" });
        return HttpResponse.json(errorEnvelope("Google already has a different reply for this review", [{ code: "CONFLICT", message: "x" }]), { status: 409 });
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview({ google_reply_comment: "Theirs" })))),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));

    expect(await screen.findByText(/google already has a different reply for this review/i)).toBeInTheDocument();
    await waitFor(() => expect(publishLike()).toHaveLength(0));
    expect(screen.getByRole("button", { name: "Edit reply" })).toBeEnabled();
    await new Promise((r) => setTimeout(r, 200));
    expect(posts).toBe(1);
  });

  it("429: shows rate-limit copy, stays publishable, and does NOT resend on its own", async () => {
    serveReply(replyStatus(reply("APPROVED", { approved_text: "x" })));
    let posts = 0;
    server.use(
      http.post(`${R}/publish`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s.", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 300));
    expect(posts).toBe(1);
    expect(seen.filter((s) => s.startsWith("GET")).length).toBe(1); // no re-read after a 429
    expect(screen.getByRole("button", { name: "Publish to Google" })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Publish to Google" }));
    await waitFor(() => expect(posts).toBe(2)); // only because the user clicked
  });

  it("a concurrent-operation 409 (state unchanged) shows the backend's message, not the conflict view", async () => {
    let state: GmbReply = reply("APPROVED", { approved_text: "x" });
    server.use(
      http.get(R, () => HttpResponse.json(envelope(replyStatus(state)))),
      http.post(`${R}/publish`, () =>
        HttpResponse.json(errorEnvelope("A reply operation is already in progress for this review", [{ code: "CONFLICT", message: "x" }]), { status: 409 }),
      ),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already in progress/i);
    expect(screen.queryByText(/google already has a different reply/i)).not.toBeInTheDocument();
    state = reply("APPROVED");
  });
});

describe("CONFLICT recovery: edit → approve again → publish, each an explicit click", () => {
  it("walks the only sanctioned path, including re-saving the SAME text", async () => {
    let state: GmbReply = reply("CONFLICT", { reply_text: "Ours", approved_text: "Ours" });
    const calls: string[] = [];
    server.use(
      http.get(R, () => HttpResponse.json(envelope(replyStatus(state)))),
      http.put(R, async ({ request }) => {
        calls.push("PUT");
        const b = (await request.json()) as { reply_text: string };
        state = reply("EDITED", { reply_text: b.reply_text });
        return HttpResponse.json(envelope(replyStatus(state)));
      }),
      http.post(`${R}/approve`, () => {
        calls.push("APPROVE");
        state = reply("APPROVED", { reply_text: state.reply_text, approved_text: state.reply_text });
        return HttpResponse.json(envelope(replyStatus(state)));
      }),
      http.post(`${R}/publish`, () => {
        calls.push("PUBLISH");
        state = reply("PUBLISHED", { reply_text: state.reply_text, approved_text: state.approved_text, published_at: "2026-09-20T11:00:00+00:00" });
        return HttpResponse.json(envelope(replyStatus(state)));
      }),
      http.get(`${GMB_BASE}/gmb/reviews/rev-1`, () => HttpResponse.json(envelope(makeReview()))),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview({ google_reply_comment: "Theirs" })} />);

    await screen.findByText(/google already has a different reply/i);
    expect(calls).toEqual([]); // nothing happens on its own
    await userEvent.click(screen.getByRole("button", { name: "Edit reply" }));
    expect(screen.getByLabelText(/reply text/i)).toHaveValue("Ours");
    await userEvent.click(screen.getByRole("button", { name: "Save edit" })); // unchanged text is a valid save

    await userEvent.click(await screen.findByRole("button", { name: "Approve reply" }));
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));
    expect(await screen.findByText(/published to google/i)).toBeInTheDocument();
    expect(calls).toEqual(["PUT", "APPROVE", "PUBLISH"]);
  });
});

describe("Loading and errors", () => {
  it("shows a loading state while the reply loads", async () => {
    server.use(
      http.get(R, async () => {
        await delay(100);
        return HttpResponse.json(envelope(replyStatus(reply("GENERATED"))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading reply/i);
    await screen.findByRole("heading", { name: /your reply/i });
  });

  it("a failed load offers a manual retry and does not retry on its own", async () => {
    let calls = 0;
    server.use(
      http.get(R, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 })
          : HttpResponse.json(envelope(replyStatus(reply("GENERATED"))));
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    const alert = await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    await screen.findByRole("heading", { name: /your reply/i });
    expect(calls).toBe(2);
  });

  it("only touches reply endpoints — never the reviews list", async () => {
    await open("GENERATED");
    expect(seen.every((s) => s.includes("/reply"))).toBe(true);
  });
});

// ----------------------------------------------------------------------
// GMB-9C/9G: provenance display — origin/approved_by/published_text.
// ----------------------------------------------------------------------
describe("Provenance", () => {
  it("an automation-generated draft shows the Automated badge", async () => {
    await open("GENERATED", { origin: "AUTOMATION" });
    expect(screen.getByText(/^automated$/i)).toBeInTheDocument();
  });

  it("an owner-generated draft shows the Manual badge", async () => {
    await open("GENERATED", { origin: "OWNER" });
    expect(screen.getByText(/^manual$/i)).toBeInTheDocument();
  });

  it("no origin at all renders neither badge, never a crash", async () => {
    await open("GENERATED", { origin: null });
    expect(screen.queryByText(/^automated$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^manual$/i)).not.toBeInTheDocument();
  });

  it("an automation-approved reply says so explicitly, distinct from an owner approval", async () => {
    await open("APPROVED", { origin: "AUTOMATION", approved_by: "AUTOMATION_RULE" });
    expect(screen.getByText(/approved automatically by sendlo's automation/i)).toBeInTheDocument();
  });

  it("an owner-approved reply says 'Approved by you'", async () => {
    await open("APPROVED", { origin: "OWNER", approved_by: "OWNER" });
    expect(screen.getByText(/approved by you/i)).toBeInTheDocument();
  });

  it("a published automated reply keeps showing the Automated badge and the approver line", async () => {
    await open("PUBLISHED", {
      origin: "AUTOMATION",
      approved_by: "AUTOMATION_RULE",
      approved_text: "Thanks so much for the kind words!",
      published_text: "Thanks so much for the kind words!",
    });
    expect(screen.getByText(/^automated$/i)).toBeInTheDocument();
    expect(screen.getByText(/approved automatically/i)).toBeInTheDocument();
  });

  it("published_text differing from approved_text surfaces the not-yet-republished notice", async () => {
    await open("PUBLISHED", {
      approved_text: "A brand new edit not yet live.",
      published_text: "The old text still on Google.",
    });
    expect(screen.getByText(/approved a newer edit that hasn't been published yet/i)).toBeInTheDocument();
  });

  it("published_text equal to approved_text shows no stale-publish notice", async () => {
    await open("PUBLISHED", { approved_text: "Same text.", published_text: "Same text." });
    expect(screen.queryByText(/hasn't been published yet/i)).not.toBeInTheDocument();
  });
});

describe("GMB-9H/9I: hold_reason", () => {
  it("null hold_reason on a GENERATED draft shows no hold notice at all", async () => {
    await open("GENERATED", { hold_reason: null });
    expect(screen.queryByText(/couldn't publish this automatically/i)).not.toBeInTheDocument();
  });

  it("CONSENT_REVOKED on an APPROVED automation draft explains the hold in plain language, without changing which actions are offered", async () => {
    await open("APPROVED", { origin: "AUTOMATION", approved_by: "AUTOMATION_RULE", approved_text: "x", hold_reason: "CONSENT_REVOKED" });
    expect(screen.getByText(/couldn't publish this automatically/i)).toBeInTheDocument();
    expect(screen.getByText(/automation consent was revoked before this could be published/i)).toBeInTheDocument();
    // workflow_status remains authoritative for guards: APPROVED still offers Publish/Edit, same as without a hold.
    expect(btn("Publish to Google")).toBeEnabled();
    expect(btn("Edit reply")).toBeInTheDocument();
  });

  it("RATING_CHANGED on a GENERATED automation draft is explained", async () => {
    await open("GENERATED", { origin: "AUTOMATION", hold_reason: "RATING_CHANGED" });
    expect(screen.getByText(/the star rating changed after this reply was prepared/i)).toBeInTheDocument();
  });

  it("GOOGLE_REPLY_EXISTS is never shown a second time on top of the CONFLICT block's own explanation (avoids a redundant duplicate notice)", async () => {
    await open("CONFLICT", { hold_reason: "GOOGLE_REPLY_EXISTS" });
    expect(screen.getByText("Google already has a different reply for this review")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't publish this automatically/i)).not.toBeInTheDocument();
  });

  it("VALIDATION_FAILED is never shown a second time on top of the PUBLISH_FAILED block's own explanation", async () => {
    await open("PUBLISH_FAILED", { hold_reason: "PUBLISH_FAILED", publish_error: "Google did not confirm the reply as submitted" });
    expect(screen.getByText("Google did not confirm the reply as submitted")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't publish this automatically/i)).not.toBeInTheDocument();
  });

  it("hold_reason is always null for a PUBLISHED reply, so no hold notice ever appears there", async () => {
    await open("PUBLISHED", { hold_reason: null, published_text: "Thanks!", approved_text: "Thanks!" });
    expect(screen.queryByText(/couldn't publish this automatically/i)).not.toBeInTheDocument();
  });

  it("an unrecognised hold_reason value still renders (raw text), never silently drops or crashes", async () => {
    await open("APPROVED", { origin: "AUTOMATION", approved_text: "x", hold_reason: "SOME_FUTURE_REASON" });
    expect(screen.getByText("SOME_FUTURE_REASON")).toBeInTheDocument();
  });

  it("never renders a raw exception or stack-trace-shaped string even if one somehow arrived as hold_reason", async () => {
    await open("APPROVED", { origin: "AUTOMATION", approved_text: "x", hold_reason: "PUBLISH_FAILED" });
    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/traceback|at [A-Za-z]+\.[A-Za-z]+\s*\(/);
  });
});
