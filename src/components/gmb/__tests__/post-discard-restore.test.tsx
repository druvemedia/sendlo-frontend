import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { qk } from "@/lib/queryKeys";
import { postGuards } from "@/lib/gmbPost";
import { PostWorkflowActions } from "@/components/gmb/post-workflow-actions";
import { WorkflowStatusBadge } from "@/components/gmb/workflow-status-badge";
import type { GmbPagedResult, GmbPost, GmbPostWorkflowStatus } from "@/types/gmb";

/**
 * POST-MGMT-2: Discard / Restore. Discard exists only for unpublished posts (GENERATED / EDITED / APPROVED /
 * PUBLISH_FAILED), asks first, and keeps the row; Restore exists only for DISCARDED and returns the post to
 * review. Both write only the server's returned post and never retry. "Unpublish from Google" is separate.
 */
const P = `${GMB_BASE}/gmb/posts/post-1`;
const seen: string[] = [];

function renderActions(status: GmbPostWorkflowStatus, over: Partial<GmbPost> = {}) {
  const post = makePost({ workflow_status: status, ...over });
  const utils = renderWithClient(<PostWorkflowActions post={post} editing={false} onEdit={() => {}} />);
  utils.client.setQueryData(qk.gmbPost(post.id), post);
  utils.client.setQueryData(qk.gmbPosts("loc-1", 1, 20, "all"), { items: [post], meta: { page: 1, page_size: 20, total: 1 } });
  utils.client.setQueryData(qk.gmbPosts("loc-1", 1, 20, "discarded"), { items: [], meta: { page: 1, page_size: 20, total: 0 } });
  return utils;
}

const button = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("postGuards — discard / restore", () => {
  it.each(["GENERATED", "EDITED", "APPROVED", "PUBLISH_FAILED"] as const)("%s can be discarded, not restored", (s) => {
    expect(postGuards(makePost({ workflow_status: s }))).toMatchObject({ canDiscard: true, canRestore: false });
  });

  it.each(["PUBLISHED", "UNPUBLISHED", "PUBLISH_UNKNOWN"] as const)("%s can never be discarded (live, removed or unconfirmed)", (s) => {
    expect(postGuards(makePost({ workflow_status: s })).canDiscard).toBe(false);
  });

  it("a post that was ever published (e.g. edited after publishing) can never be discarded", () => {
    for (const s of ["EDITED", "APPROVED", "PUBLISH_FAILED"] as const) {
      expect(postGuards(makePost({ workflow_status: s, published_at: "2026-09-21T10:00:00Z" })).canDiscard).toBe(false);
    }
  });

  it("DISCARDED can only be restored", () => {
    expect(postGuards(makePost({ workflow_status: "DISCARDED" }))).toMatchObject({
      canRestore: true, canDiscard: false, canEdit: false, canApprove: false, canPublish: false,
    });
  });
});

describe("PostWorkflowActions — Discard", () => {
  it.each(["PUBLISHED", "UNPUBLISHED", "PUBLISH_UNKNOWN"] as const)("%s shows no Discard control", (s) => {
    renderActions(s);
    expect(button(/discard/i)).not.toBeInTheDocument();
  });

  it("an edited post with an earlier publication shows no Discard control", () => {
    renderActions("EDITED", { published_at: "2026-09-21T10:00:00Z" });
    expect(button("Edit post")).toBeInTheDocument();
    expect(button(/discard/i)).not.toBeInTheDocument();
  });

  it("asks first; cancelling sends nothing", async () => {
    renderActions("GENERATED");
    await userEvent.click(button("Discard")!);
    expect(await screen.findByText("Discard this post?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(seen.filter((r) => r.startsWith("POST"))).toEqual([]);
  });

  it("on confirm sends one POST /discard, writes the server's post, and re-reads the filtered views", async () => {
    server.use(http.post(`${P}/discard`, () => HttpResponse.json(envelope(makePost({ workflow_status: "DISCARDED" })))));
    const { client } = renderActions("APPROVED");
    await userEvent.click(button("Discard")!);
    await userEvent.click(await screen.findByRole("button", { name: "Discard post" }));
    await waitFor(() => expect(client.getQueryData<GmbPost>(qk.gmbPost("post-1"))?.workflow_status).toBe("DISCARDED"));
    expect(seen.filter((r) => r === "POST /posts/post-1/discard")).toHaveLength(1);
    expect(client.getQueryState(qk.gmbPosts("loc-1", 1, 20, "discarded"))?.isInvalidated).toBe(true);
  });

  it("a 409 (e.g. publishing already started) shows the server's message, re-reads the post, and is not retried", async () => {
    server.use(
      http.post(`${P}/discard`, () =>
        HttpResponse.json(errorEnvelope("This post is being published now and can't be discarded."), { status: 409 }),
      ),
      http.get(P, () => HttpResponse.json(envelope(makePost({ workflow_status: "PUBLISHED" })))),
    );
    renderActions("APPROVED");
    await userEvent.click(button("Discard")!);
    await userEvent.click(await screen.findByRole("button", { name: "Discard post" }));
    await waitFor(() => expect(seen).toContain("GET /posts/post-1"));
    expect(seen.filter((r) => r === "POST /posts/post-1/discard")).toHaveLength(1);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

describe("PostWorkflowActions — Restore", () => {
  it("a DISCARDED post offers only Restore", () => {
    renderActions("DISCARDED");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Restore post"]);
  });

  it("Restore sends one POST /restore and shows the returned review state (never approved/published)", async () => {
    server.use(http.post(`${P}/restore`, () => HttpResponse.json(envelope(makePost({ workflow_status: "GENERATED" })))));
    const { client } = renderActions("DISCARDED");
    await userEvent.click(button("Restore post")!);
    await waitFor(() => expect(client.getQueryData<GmbPost>(qk.gmbPost("post-1"))?.workflow_status).toBe("GENERATED"));
    expect(seen.filter((r) => r.startsWith("POST"))).toEqual(["POST /posts/post-1/restore"]);
    const all = client.getQueryData<GmbPagedResult<GmbPost>>(qk.gmbPosts("loc-1", 1, 20, "all"));
    expect(all?.items[0].workflow_status).toBe("GENERATED");
  });
});

describe("WorkflowStatusBadge", () => {
  it("labels DISCARDED distinctly from Removed from Google", () => {
    const { unmount } = renderWithClient(<WorkflowStatusBadge status="DISCARDED" />);
    expect(screen.getByText("Discarded")).toBeInTheDocument();
    unmount();
    renderWithClient(<WorkflowStatusBadge status="UNPUBLISHED" />);
    expect(screen.getByText("Removed from Google")).toBeInTheDocument();
  });
});
