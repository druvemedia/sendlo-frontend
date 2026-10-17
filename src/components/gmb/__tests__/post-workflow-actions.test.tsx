import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";
import { PostWorkflowActions } from "@/components/gmb/post-workflow-actions";
import type { GmbPost, GmbPostType, GmbPostWorkflowStatus } from "@/types/gmb";

const P = `${GMB_BASE}/gmb/posts/post-1`;
const onEdit = vi.fn();
const seen: string[] = [];

function renderActions(status: GmbPostWorkflowStatus | null, type: GmbPostType = "UPDATE", over: Partial<GmbPost> = {}, editing = false) {
  const post = makePost({ workflow_status: status, post_type: type, ...over });
  const utils = renderWithClient(<PostWorkflowActions post={post} editing={editing} onEdit={onEdit} />);
  utils.client.setQueryData(qk.gmbPost(post.id), post);
  utils.client.setQueryData(qk.gmbPosts("loc-1", 1, 20), { items: [post], meta: { page: 1, page_size: 20, total: 1 } });
  return utils;
}

const button = (name: string | RegExp) => screen.queryByRole("button", { name });
/** Anything that could publish, retry, or force — as a button OR as text. */
const publishLike = () => screen.queryAllByRole("button", { name: /publish|retry|force|overwrite|republish/i });
const publishText = () => screen.queryAllByText(/publish|retry/i);

beforeEach(() => {
  seen.length = 0;
  onEdit.mockClear();
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("PostWorkflowActions — UPDATE posts", () => {
  it.each(["GENERATED", "EDITED"] as const)("%s → Edit + Approve; no Publish", (s) => {
    renderActions(s);
    expect(button("Edit post")).toBeInTheDocument();
    expect(button("Approve post")).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
  });

  it("APPROVED → Edit + Publish; no Approve", () => {
    renderActions("APPROVED");
    expect(button("Edit post")).toBeInTheDocument();
    expect(button("Publish to Google")).toBeEnabled();
    expect(button("Approve post")).not.toBeInTheDocument();
  });

  it("PUBLISHED → Edit only: Publish absent, Retry absent", () => {
    renderActions("PUBLISHED");
    expect(button("Edit post")).toBeInTheDocument();
    expect(publishLike()).toHaveLength(0);
    expect(button("Approve post")).not.toBeInTheDocument();
  });

  it("PUBLISH_FAILED → Edit + Retry Publish (a definitive failure: retry is offered, user-initiated)", () => {
    renderActions("PUBLISH_FAILED");
    expect(button("Edit post")).toBeInTheDocument();
    expect(button("Retry Publish")).toBeEnabled();
    expect(button("Publish to Google")).not.toBeInTheDocument();
  });

  it("PUBLISH_UNKNOWN → Edit ONLY: Publish absent, Retry absent, no Approve, no force", () => {
    renderActions("PUBLISH_UNKNOWN");
    expect(button("Edit post")).toBeEnabled();
    expect(publishLike()).toHaveLength(0);
    expect(button("Retry Publish")).not.toBeInTheDocument();
    expect(button("Approve post")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("PUBLISH_FAILED and PUBLISH_UNKNOWN are told apart: only FAILED can retry", () => {
    const { unmount } = renderActions("PUBLISH_FAILED");
    expect(button("Retry Publish")).toBeInTheDocument();
    unmount();
    renderActions("PUBLISH_UNKNOWN");
    expect(button("Retry Publish")).not.toBeInTheDocument();
  });

  it("while editing, the Edit button is not offered again", () => {
    renderActions("GENERATED", "UPDATE", {}, true);
    expect(button("Edit post")).not.toBeInTheDocument();
    expect(button("Approve post")).toBeInTheDocument();
  });

  it("a null / unrecognised status shows no workflow controls at all", () => {
    for (const s of [null, "SOMETHING_NEW" as never]) {
      const { unmount } = renderActions(s);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      unmount();
    }
  });
});

describe("PostWorkflowActions — OFFER and EVENT never publish", () => {
  const ALL = ["GENERATED", "EDITED", "APPROVED", "PUBLISHED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const;

  it.each(["OFFER", "EVENT"] as const)("%s: no Publish / Retry Publish element EXISTS in the DOM in any state", (type) => {
    for (const s of ALL) {
      const { container, unmount } = renderActions(s, type);
      expect(screen.queryByRole("button", { name: /publish/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
      expect(screen.queryByText(/publish/i)).toBeNull();
      expect(screen.queryByText(/retry/i)).toBeNull();
      expect(publishText()).toHaveLength(0);
      expect(container.querySelector("[disabled]")).toBeNull(); // not merely disabled: nothing disabled is there either
      unmount();
    }
  });

  it.each(["OFFER", "EVENT"] as const)("%s can still be edited and (from GENERATED/EDITED) approved", (type) => {
    renderActions("GENERATED", type);
    expect(button("Edit post")).toBeInTheDocument();
    expect(button("Approve post")).toBeInTheDocument();
  });

  it.each(["OFFER", "EVENT"] as const)("%s APPROVED offers Edit (and POST-MGMT-2 Discard) only", (type) => {
    renderActions("APPROVED", type);
    expect(button("Edit post")).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Edit post", "Discard"]);
  });
});

describe("PostWorkflowActions — behaviour", () => {
  it("Edit is an explicit click that calls onEdit and sends nothing", async () => {
    renderActions("PUBLISH_UNKNOWN");
    await userEvent.click(button("Edit post")!);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);
  });

  it("Approve: one POST with no body; patches the post and its list row without a list GET", async () => {
    let raw = "x";
    server.use(
      http.post(`${P}/approve`, async ({ request }) => {
        raw = await request.text();
        return HttpResponse.json(envelope(makePost({ workflow_status: "APPROVED" })));
      }),
    );
    const { client } = renderActions("GENERATED");
    await userEvent.click(button("Approve post")!);
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("APPROVED"));
    expect(raw).toBe("");
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
    expect((client.getQueryData(qk.gmbPosts("loc-1", 1, 20)) as { items: GmbPost[] }).items[0].workflow_status).toBe("APPROVED");
  });

  it("Publish: disabled with a visible 'Publishing…' state while in flight; double click → one request; NO body", async () => {
    let posts = 0;
    let raw = "x";
    server.use(
      http.post(`${P}/publish`, async ({ request }) => {
        posts++;
        raw = await request.text();
        await delay(150);
        return HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISHED", published_at: "2026-09-20T10:00:00+00:00" })));
      }),
    );
    const { client } = renderActions("APPROVED");
    await userEvent.click(button("Publish to Google")!);
    const busy = await screen.findByRole("button", { name: /publishing/i });
    expect(busy).toBeDisabled();
    expect(screen.getByText(/publishing to google…/i)).toBeInTheDocument();
    expect(button("Edit post")).toBeDisabled();
    await userEvent.click(busy);
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("PUBLISHED"));
    expect(posts).toBe(1);
    expect(raw).toBe("");
  });

  it("429 on publish: rate-limit copy, NOT resent, no re-read, still user-retryable", async () => {
    let posts = 0;
    server.use(
      http.post(`${P}/publish`, () => {
        posts++;
        return HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s.", [{ code: "RATE_LIMITED", message: "x" }]), { status: 429 });
      }),
    );
    renderActions("APPROVED");
    await userEvent.click(button("Publish to Google")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(/wait a moment/i);
    await new Promise((r) => setTimeout(r, 300));
    expect(posts).toBe(1);
    expect(seen.filter((s) => s.startsWith("GET"))).toEqual([]);
    expect(button("Publish to Google")).toBeEnabled();
    await userEvent.click(button("Publish to Google")!);
    await waitFor(() => expect(posts).toBe(2)); // only because the user clicked again
  });

  it("a stale-state 409 (server already moved on) shows the backend's workflow message and re-reads once", async () => {
    let posts = 0;
    let gets = 0;
    server.use(
      http.post(`${P}/publish`, () => {
        posts++;
        return HttpResponse.json(
          errorEnvelope("This post's previous publish outcome could not be confirmed and requires manual verification (check Google Business Profile directly) before it can be edited and republished — it cannot be retried automatically.", [{ code: "CONFLICT", message: "x" }]),
          { status: 409 },
        );
      }),
      http.get(P, () => {
        gets++;
        return HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISH_UNKNOWN" })));
      }),
    );
    const { client } = renderActions("APPROVED");
    await userEvent.click(button("Publish to Google")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot be retried automatically/i);
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).workflow_status).toBe("PUBLISH_UNKNOWN"));
    await new Promise((r) => setTimeout(r, 150));
    expect(posts).toBe(1);
    expect(gets).toBe(1);
  });
});
