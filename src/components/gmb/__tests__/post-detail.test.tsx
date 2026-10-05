import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import type { GmbPost, GmbPostType, GmbPostWorkflowStatus } from "@/types/gmb";

// GMB-10H-4: `PostView` now reads `useGmbParams()` (for the "part of a recurring series" link), which
// needs a real Next.js App Router context this suite never provided before — same established mock
// `gmb-posts.test.tsx` already uses for the same reason.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=posts&location=loc-1"),
}));

import { PostDetail } from "@/components/gmb/post-detail";

const P = `${GMB_BASE}/gmb/posts/post-1`;
const seen: string[] = [];
const onUnavailable = vi.fn();
const count = (prefix: string) => seen.filter((s) => s.startsWith(prefix)).length;

function servePost(status: GmbPostWorkflowStatus | null, type: GmbPostType = "UPDATE", over: Partial<GmbPost> = {}) {
  server.use(http.get(P, () => HttpResponse.json(envelope(makePost({ workflow_status: status, post_type: type, ...over })))));
}
async function open(status: GmbPostWorkflowStatus | null, type: GmbPostType = "UPDATE", over: Partial<GmbPost> = {}) {
  servePost(status, type, over);
  const utils = renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/gmb?section=posts" onUnavailable={onUnavailable} />);
  await screen.findByRole("heading", { level: 2 });
  return utils;
}
const btn = (name: string | RegExp) => screen.queryByRole("button", { name });
const publishLike = () => screen.queryAllByRole("button", { name: /publish|retry|force|overwrite/i });

beforeEach(() => {
  seen.length = 0;
  onUnavailable.mockClear();
  window.localStorage.clear();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("PostDetail — per-state presentation", () => {
  it("GENERATED / EDITED: draft content, Edit + Approve, no publish", async () => {
    await open("GENERATED");
    expect(screen.getAllByText("Original title").length).toBeGreaterThan(0);
    expect(screen.getByText("Original body text for the post.")).toBeInTheDocument();
    expect(screen.getByText(/ai draft — edit it if you like/i)).toBeInTheDocument();
    expect(btn("Approve post")).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
  });

  it("EDITED shows the owner's edits (not the original) and the edit note", async () => {
    await open("EDITED", "UPDATE", { edited_title: "My title", edited_body: "My edited body text here." });
    expect(screen.getAllByText("My title").length).toBeGreaterThan(0);
    expect(screen.getByText("My edited body text here.")).toBeInTheDocument();
    expect(screen.queryByText("Original body text for the post.")).not.toBeInTheDocument();
    expect(screen.getByText(/edited by you/i)).toBeInTheDocument();
  });

  it("APPROVED shows the frozen approved content (and never says Published); Publish is available", async () => {
    await open("APPROVED", "UPDATE", {
      edited_body: "Newer live draft",
      approved_title: "Frozen title",
      approved_body: "Frozen approved body.",
      approved_cta_text: "Frozen cta",
      approved_cta_action_type: "BOOK",
      approved_cta_url: "https://frozen.example/book",
      approved_at: "2026-09-20T09:00:00+00:00",
    });
    expect(screen.getByText(/approved — ready to publish/i)).toBeInTheDocument();
    expect(screen.getByText("Frozen approved body.")).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/frozen\.example\/book/)).toBeInTheDocument();
    expect(screen.queryByText("Newer live draft")).not.toBeInTheDocument();
    expect(screen.queryByText(/published to google/i)).not.toBeInTheDocument();
    expect(btn("Publish to Google")).toBeEnabled();
  });

  it("PUBLISHED: 'Published to Google', Publish absent, Edit only", async () => {
    await open("PUBLISHED", "UPDATE", { approved_body: "Live body text.", published_at: "2026-09-20T10:00:00+00:00" });
    expect(screen.getByText(/published to google/i)).toBeInTheDocument();
    expect(screen.getByText(/on google: published on google/i)).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
    expect(btn("Edit post")).toBeInTheDocument();
  });

  it("editing a PUBLISHED post says it starts a NEW version and doesn't change the live post", async () => {
    await open("PUBLISHED", "UPDATE", { approved_body: "Live body text.", published_at: "2026-09-20T10:00:00+00:00" });
    await userEvent.click(btn("Edit post")!);
    expect(screen.getByText(/starts a new version of this post/i)).toBeInTheDocument();
    expect(screen.getByText(/doesn.t change the post that.s already on google/i)).toBeInTheDocument();
    expect(screen.queryByText(/edit(ing)? the live/i)).not.toBeInTheDocument();
  });

  it("editing an APPROVED post says approval is cancelled", async () => {
    await open("APPROVED", "UPDATE", { approved_body: "x" });
    await userEvent.click(btn("Edit post")!);
    expect(screen.getByText(/returns this post to .edited/i)).toBeInTheDocument();
  });

  it("PUBLISH_FAILED: shows publish_error and Retry Publish + Edit — and makes NO claim about whether a Google post exists", async () => {
    await open("PUBLISH_FAILED", "UPDATE", { approved_body: "x", publish_error: "Google did not confirm the post as submitted (state='REJECTED')" });
    expect(screen.getByText(/did not confirm the post as submitted/i)).toBeInTheDocument();
    expect(screen.getByText(/you can retry publishing, or edit the post first/i)).toBeInTheDocument();
    // Google may have created a resource whose state/content didn't match, so never assert that nothing exists.
    expect(screen.queryByText(/nothing was published|not published|no post was created|wasn.t published/i)).not.toBeInTheDocument();
    expect(btn("Retry Publish")).toBeEnabled();
    expect(btn("Edit post")).toBeInTheDocument();
    expect(screen.queryByText(/couldn.t confirm whether this post was created/i)).not.toBeInTheDocument();
  });

  it("legacy post (no structured CTA anywhere) renders 'No button' and loads normally", async () => {
    await open("GENERATED", "UPDATE", { edited_cta_action_type: null, edited_cta_url: null, approved_cta_action_type: null, approved_cta_url: null });
    expect(screen.getByText("No button")).toBeInTheDocument();
  });

  it("a CALL button is described without a link", async () => {
    await open("EDITED", "UPDATE", { edited_cta_action_type: "CALL", edited_cta_url: null });
    expect(screen.getByText(/call/i, { selector: "dd" })).toHaveTextContent(/uses this location.s phone number/i);
  });

  it("the structured button is shown apart from the free-text CTA text", async () => {
    await open("EDITED", "UPDATE", { edited_cta_text: "Order now", edited_cta_action_type: "ORDER", edited_cta_url: "https://x.example/order" });
    expect(screen.getByText("CTA text")).toBeInTheDocument();
    expect(screen.getByText("Button")).toBeInTheDocument();
    expect(screen.getByText("Order now")).toBeInTheDocument();
  });
});

describe("PostDetail — PUBLISH_UNKNOWN (correctness-critical)", () => {
  it("shows a strong, accessible warning: not confirmed, Google may already have it, verify on Google Business Profile", async () => {
    await open("PUBLISH_UNKNOWN", "UPDATE", { approved_body: "Body", publish_error: "Publish outcome could not be confirmed after a network failure" });
    const warning = screen.getByRole("alert");
    expect(warning).toHaveTextContent(/couldn.t confirm whether this post was created on google/i);
    expect(warning).toHaveTextContent(/google may already have created this post/i);
    expect(warning).toHaveTextContent(/check google business profile directly before editing and republishing/i);
    expect(warning).toHaveTextContent(/does not fix or remove any post that may already exist/i);
    expect(warning).toHaveTextContent(/won.t retry this automatically/i);
    expect(screen.getAllByText("Publish outcome unknown").length).toBeGreaterThan(0); // text badge, not colour alone
    expect(screen.getByText(/on google: google outcome not confirmed/i)).toBeInTheDocument();
  });

  it("Edit and the read-only Check Google (GMB-12I-1) are the ONLY actions: no Publish, no Retry, no Approve", async () => {
    await open("PUBLISH_UNKNOWN");
    expect(btn("Edit post")).toBeEnabled();
    expect(publishLike()).toHaveLength(0);
    expect(btn("Approve post")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button").map((b) => b.textContent?.trim()).sort()).toEqual(["Check Google", "Edit post"]);
  });

  it("does nothing on its own: no publish/edit/approve request, ever, however long it sits", async () => {
    await open("PUBLISH_UNKNOWN");
    await new Promise((r) => setTimeout(r, 400));
    expect(seen.filter((s) => s.startsWith("POST") || s.startsWith("PUT"))).toEqual([]);
    expect(count("GET")).toBe(1); // just the initial load — no polling / reconciliation
  });

  it("is visibly different from PUBLISH_FAILED (which has its own message and a Retry)", async () => {
    const { unmount } = await open("PUBLISH_UNKNOWN");
    expect(screen.queryByText(/you can retry publishing/i)).not.toBeInTheDocument();
    unmount();
    await open("PUBLISH_FAILED", "UPDATE", { approved_body: "x", publish_error: "rejected" });
    expect(screen.queryByText(/couldn.t confirm whether/i)).not.toBeInTheDocument();
    expect(btn("Retry Publish")).toBeInTheDocument();
  });

  it("recovery is explicit at every step: Edit → (save) EDITED → Approve becomes available → Approve → Publish becomes available", async () => {
    let state: GmbPost = makePost({ workflow_status: "PUBLISH_UNKNOWN", approved_body: "Body", edited_body: "Body that is long enough." });
    const calls: string[] = [];
    server.use(
      http.get(P, () => HttpResponse.json(envelope(state))),
      http.put(P, async () => {
        calls.push("PUT");
        state = makePost({ workflow_status: "EDITED", edited_body: "Body that is long enough." });
        return HttpResponse.json(envelope(state));
      }),
      http.post(`${P}/approve`, () => {
        calls.push("APPROVE");
        state = makePost({ workflow_status: "APPROVED", approved_body: "Body that is long enough." });
        return HttpResponse.json(envelope(state));
      }),
      http.post(`${P}/publish`, () => {
        calls.push("PUBLISH");
        state = makePost({ workflow_status: "PUBLISHED", approved_body: "Body that is long enough.", published_at: "2026-09-20T11:00:00+00:00" });
        return HttpResponse.json(envelope(state));
      }),
    );
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);

    await screen.findByText(/couldn.t confirm whether this post was created/i);
    expect(btn("Approve post")).not.toBeInTheDocument();
    expect(calls).toEqual([]);

    await userEvent.click(btn("Edit post")!);
    expect(calls).toEqual([]); // opening the editor is not an edit
    await userEvent.click(screen.getByRole("button", { name: "Save edit" }));

    expect(await screen.findByRole("button", { name: "Approve post" })).toBeInTheDocument();
    expect(screen.queryByText(/couldn.t confirm whether/i)).not.toBeInTheDocument();
    expect(publishLike()).toHaveLength(0); // still nothing to publish until approved
    expect(calls).toEqual(["PUT"]);

    await userEvent.click(screen.getByRole("button", { name: "Approve post" }));
    expect(await screen.findByRole("button", { name: "Publish to Google" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Publish to Google" }));
    expect(await screen.findByText(/published to google/i)).toBeInTheDocument();
    expect(calls).toEqual(["PUT", "APPROVE", "PUBLISH"]);
  });

  it("an ambiguous publish failure flips the UI to the UNKNOWN warning (state observed, not assumed) and offers no retry", async () => {
    let state: GmbPost = makePost({ workflow_status: "APPROVED", approved_body: "Body" });
    let publishes = 0;
    server.use(
      http.get(P, () => HttpResponse.json(envelope(state))),
      http.post(`${P}/publish`, () => {
        publishes++;
        state = makePost({ workflow_status: "PUBLISH_UNKNOWN", approved_body: "Body", publish_error: "Publish outcome could not be confirmed after a network failure" });
        return HttpResponse.json(errorEnvelope("Publishing the post failed: outcome could not be confirmed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
      }),
    );
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));

    expect(await screen.findByText(/couldn.t confirm whether this post was created on google/i)).toBeInTheDocument();
    await waitFor(() => expect(publishLike()).toHaveLength(0));
    expect(screen.queryByText(/publishing the post failed/i)).not.toBeInTheDocument(); // no duplicate generic banner
    await new Promise((r) => setTimeout(r, 250));
    expect(publishes).toBe(1); // never auto-retried
  });

  it("a definitive publish failure flips the UI to PUBLISH_FAILED with the error and a user-initiated Retry", async () => {
    let state: GmbPost = makePost({ workflow_status: "APPROVED", approved_body: "Body" });
    let publishes = 0;
    server.use(
      http.get(P, () => HttpResponse.json(envelope(state))),
      http.post(`${P}/publish`, () => {
        publishes++;
        if (publishes === 1) {
          state = makePost({ workflow_status: "PUBLISH_FAILED", approved_body: "Body", publish_error: "Google rejected the post (policy)" });
          return HttpResponse.json(errorEnvelope("Publishing the post failed", [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]), { status: 502 });
        }
        state = makePost({ workflow_status: "PUBLISHED", approved_body: "Body", published_at: "2026-09-20T11:00:00+00:00" });
        return HttpResponse.json(envelope(state));
      }),
    );
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish to Google" }));
    expect(await screen.findByRole("button", { name: "Retry Publish" })).toBeEnabled();
    expect(screen.getByText("Google rejected the post (policy)")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 200));
    expect(publishes).toBe(1);
    await userEvent.click(screen.getByRole("button", { name: "Retry Publish" }));
    expect(await screen.findByText(/published to google/i)).toBeInTheDocument();
    expect(publishes).toBe(2);
  });
});

describe("PostDetail — OFFER / EVENT", () => {
  it.each(["OFFER", "EVENT"] as const)("%s: says it can't be published yet, and no Publish / Retry element exists in ANY state", async (type) => {
    for (const s of ["GENERATED", "EDITED", "APPROVED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN", "PUBLISHED"] as const) {
      const { unmount } = await open(s, type, { approved_body: "x", publish_error: s === "PUBLISH_FAILED" ? "unsupported" : null });
      expect(screen.getByRole("note")).toHaveTextContent(/can.t publish (offer|event) posts to google yet/i);
      expect(screen.queryByRole("button", { name: /publish/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
      expect(screen.queryByText(/ready to publish/i)).toBeNull();
      expect(btn("Edit post")).toBeInTheDocument();
      unmount();
    }
  });

  it("an approved OFFER reads 'Approved', not 'Ready to publish'", async () => {
    await open("APPROVED", "OFFER", { approved_body: "x" });
    expect(screen.getByRole("status")).toHaveTextContent(/^approved/i);
    expect(screen.queryByText(/ready to publish/i)).not.toBeInTheDocument();
  });
});

describe("PostDetail — loading, errors, retention", () => {
  it("a 404 is 'no longer available' (not a retryable error) and reports onUnavailable once", async () => {
    server.use(http.get(P, () => HttpResponse.json(errorEnvelope("Post not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 })));
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/back" onUnavailable={onUnavailable} />);
    expect(await screen.findByText("This post is no longer available.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /all posts/i })).toHaveAttribute("href", "/back");
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it("a non-404 error is a retryable error, not 'unavailable'; not retried until asked", async () => {
    let calls = 0;
    server.use(
      http.get(P, () => {
        calls++;
        return calls === 1 ? HttpResponse.json(errorEnvelope("boom", [{ code: "INTERNAL", message: "x" }]), { status: 500 }) : HttpResponse.json(envelope(makePost()));
      }),
    );
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    const alert = await screen.findByRole("alert");
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
    expect(screen.queryByText(/no longer available/i)).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    await screen.findByRole("heading", { level: 2 });
    expect(calls).toBe(2);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("shows a loading state first", async () => {
    server.use(http.get(P, async () => { await new Promise((r) => setTimeout(r, 80)); return HttpResponse.json(envelope(makePost())); }));
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading post/i);
    await screen.findByRole("heading", { level: 2 });
  });
});

describe("PostDetail — belongs to the selected location", () => {
  it("renders a post whose gmb_location_id matches the selected location", async () => {
    servePost("GENERATED");
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);
    expect(await screen.findByRole("heading", { level: 2, name: "Original title" })).toBeInTheDocument();
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("a post of ANOTHER location is never rendered — no content, no actions — and is reported as unavailable", async () => {
    servePost("APPROVED", "UPDATE", { gmb_location_id: "loc-2", approved_body: "Foreign approved body" });
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/x" onUnavailable={onUnavailable} />);

    expect(await screen.findByText("This post is no longer available.")).toBeInTheDocument();
    expect(screen.queryByText("Foreign approved body")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Original title" })).not.toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
    expect(btn("Approve post")).not.toBeInTheDocument();
    expect(btn(/^edit/i)).not.toBeInTheDocument();
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    expect(reqs()).toEqual([]);
  });
});

const reqs = () => seen.filter((s) => !s.startsWith("GET"));
