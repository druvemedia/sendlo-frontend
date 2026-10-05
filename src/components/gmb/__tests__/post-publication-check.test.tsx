import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { LIVE_ACTION_REASON_MESSAGES } from "@/lib/gmbErrors";
import type { GmbPost, GmbPublicationCheck, GmbPublicationCheckOutcome } from "@/types/gmb";

// GMB-12I-1: "Check Google" / "Mark as not published" for a PUBLISH_UNKNOWN post.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=posts&location=loc-1"),
}));

import { PostDetail } from "@/components/gmb/post-detail";
import { MARK_NOT_PUBLISHED_EXPLANATION, PUBLICATION_CHECK_MESSAGES } from "@/components/gmb/post-publication-check";

const P = `${GMB_BASE}/gmb/posts/post-1`;
const seen: string[] = [];
const count = (entry: string) => seen.filter((s) => s === entry).length;
const unknown = (over: Partial<GmbPost> = {}) =>
  makePost({ workflow_status: "PUBLISH_UNKNOWN", approved_body: "Approved text body here.", publish_error: "Outcome unknown.", ...over });
const check = (outcome: GmbPublicationCheckOutcome, over: Partial<GmbPublicationCheck> = {}): GmbPublicationCheck => ({
  outcome, reason: null, checked_at: "2026-10-05T10:00:00Z", can_mark_not_published: outcome === "NOT_FOUND", ...over,
});

async function open(post: GmbPost) {
  server.use(http.get(P, () => HttpResponse.json(envelope(post))));
  renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/gmb?section=posts" onUnavailable={vi.fn()} />);
  await screen.findByRole("heading", { level: 2 });
}
function serveVerify(outcome: GmbPublicationCheckOutcome, post: GmbPost, reason: string | null = null) {
  server.use(http.post(`${P}/verify-publication`, () =>
    HttpResponse.json(envelope({ outcome, reason, workflow_status: post.workflow_status, post }, "Checked Google")),
  ));
}
const btn = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("Check Google — only for PUBLISH_UNKNOWN", () => {
  it("is offered on a PUBLISH_UNKNOWN post, inside its warning, with no retry/publish control", async () => {
    await open(unknown());
    expect(btn("Check Google")).toBeEnabled();
    expect(btn(/retry/i)).not.toBeInTheDocument();
    expect(btn(/publish to google/i)).not.toBeInTheDocument();
    expect(btn(/mark as not published/i)).not.toBeInTheDocument();
  });

  it.each(["PUBLISHED", "PUBLISH_FAILED", "APPROVED", "GENERATED", "UNPUBLISHED"] as const)("is absent for %s", async (status) => {
    await open(makePost({ workflow_status: status, approved_body: "Approved text body here." }));
    expect(btn("Check Google")).not.toBeInTheDocument();
    expect(btn(/mark as not published/i)).not.toBeInTheDocument();
  });
});

describe("results", () => {
  it("NOT_FOUND: says so and (per the backend) offers Mark as not published", async () => {
    serveVerify("NOT_FOUND", unknown({ publication_check: check("NOT_FOUND") }));
    const user = userEvent.setup();
    await open(unknown());
    await user.click(btn("Check Google")!);
    expect(await screen.findByText(PUBLICATION_CHECK_MESSAGES.NOT_FOUND)).toBeInTheDocument();
    expect(btn(/mark as not published/i)).toBeInTheDocument();
    expect(count("POST /posts/post-1/verify-publication")).toBe(1);
  });

  it("FOUND: the post shows as published with a found message", async () => {
    serveVerify("FOUND_LINKED", makePost({ workflow_status: "PUBLISHED", approved_body: "Approved text body here.", can_unpublish_from_google: true }));
    const user = userEvent.setup();
    await open(unknown());
    await user.click(btn("Check Google")!);
    expect(await screen.findByText(PUBLICATION_CHECK_MESSAGES.FOUND_LINKED)).toBeInTheDocument();
    expect(btn("Check Google")).not.toBeInTheDocument();
    expect(screen.getByText(/published to google/i)).toBeInTheDocument();
  });

  it("AMBIGUOUS: asks for manual review and never offers Mark as not published", async () => {
    serveVerify("AMBIGUOUS", unknown({ publication_check: check("AMBIGUOUS") }));
    const user = userEvent.setup();
    await open(unknown());
    await user.click(btn("Check Google")!);
    expect(await screen.findByText(PUBLICATION_CHECK_MESSAGES.AMBIGUOUS)).toBeInTheDocument();
    expect(btn(/mark as not published/i)).not.toBeInTheDocument();
  });

  it("FAILED: unavailable copy, nothing raw", async () => {
    serveVerify("FAILED", unknown({ publication_check: check("FAILED", { reason: "GOOGLE_UNAVAILABLE" }) }), "GOOGLE_UNAVAILABLE");
    const user = userEvent.setup();
    await open(unknown());
    await user.click(btn("Check Google")!);
    expect(await screen.findByText(PUBLICATION_CHECK_MESSAGES.FAILED)).toBeInTheDocument();
    expect(screen.queryByText(/GOOGLE_UNAVAILABLE/)).not.toBeInTheDocument();
  });

  it("a 409 TOO_EARLY maps to fixed copy and is not retried", async () => {
    const msg = "Google may still be processing this post; check again in a few minutes";
    server.use(http.post(`${P}/verify-publication`, () =>
      HttpResponse.json({ ...errorEnvelope(msg, [{ code: "CONFLICT", message: msg }]), errors: [{ code: "CONFLICT", message: msg, reason: "TOO_EARLY" }] }, { status: 409 }),
    ));
    const user = userEvent.setup();
    await open(unknown());
    await user.click(btn("Check Google")!);
    expect(await screen.findByText(LIVE_ACTION_REASON_MESSAGES.TOO_EARLY)).toBeInTheDocument();
    expect(count("POST /posts/post-1/verify-publication")).toBe(1);
  });

  it("never renders a Google resource id", async () => {
    await open(unknown({ publication_check: check("NOT_FOUND") }));
    expect(document.body.textContent).not.toMatch(/localPosts|accounts\/\d+\/locations/);
  });
});

describe("Mark as not published", () => {
  it("a recent NOT_FOUND (server says can_mark) shows it; a stale one does not", async () => {
    await open(unknown({ publication_check: check("NOT_FOUND", { can_mark_not_published: true }) }));
    expect(btn(/mark as not published/i)).toBeInTheDocument();
  });

  it("a stale NOT_FOUND hides it", async () => {
    await open(unknown({ publication_check: check("NOT_FOUND", { can_mark_not_published: false }) }));
    expect(btn(/mark as not published/i)).not.toBeInTheDocument();
    expect(screen.getByText(PUBLICATION_CHECK_MESSAGES.NOT_FOUND)).toBeInTheDocument();
  });

  it("requires the explicit confirmation, sends confirm:true, then the server's PUBLISH_FAILED shows Retry Publish", async () => {
    let body: unknown;
    server.use(http.post(`${P}/mark-not-published`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_FAILED", approved_body: "Approved text body here.", publish_error: "Not found on Google during a recent check; marked as not published by you." })));
    }));
    const user = userEvent.setup();
    await open(unknown({ publication_check: check("NOT_FOUND") }));
    await user.click(btn(/mark as not published/i)!);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(MARK_NOT_PUBLISHED_EXPLANATION)).toBeInTheDocument();
    expect(MARK_NOT_PUBLISHED_EXPLANATION).toMatch(/creates a new Google post/);
    expect(MARK_NOT_PUBLISHED_EXPLANATION).toMatch(/not sure/i);
    expect(count("POST /posts/post-1/mark-not-published")).toBe(0);
    await user.click(within(dialog).getByRole("button", { name: /yes, it's not on google/i }));

    await waitFor(() => expect(body).toEqual({ confirm: true }));
    expect(await screen.findByRole("button", { name: /retry publish/i })).toBeInTheDocument();
    expect(btn("Check Google")).not.toBeInTheDocument();
    expect(count("POST /posts/post-1/publish")).toBe(0); // nothing publishes by itself
  });

  it("cancelling the confirmation sends nothing", async () => {
    const user = userEvent.setup();
    await open(unknown({ publication_check: check("NOT_FOUND") }));
    await user.click(btn(/mark as not published/i)!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: /cancel/i }));
    expect(count("POST /posts/post-1/mark-not-published")).toBe(0);
  });
});
