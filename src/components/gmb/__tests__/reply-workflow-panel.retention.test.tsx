import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeReply, makeReview, renderWithClient, replyStatus, setAuthenticated } from "@/test/gmb-test-utils";
import { ReplyWorkflowPanel } from "@/components/gmb/reply-workflow-panel";

const R = `${GMB_BASE}/gmb/reviews/rev-1/reply`;
const onUnavailable = vi.fn();
beforeEach(() => {
  onUnavailable.mockClear();
  setAuthenticated();
});

describe("Reply panel — retention and wording", () => {
  it("a 404 on the reply means the review expired: 'no longer available' (not a server error), reported once, no retry button", async () => {
    let calls = 0;
    server.use(
      http.get(R, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Review not found", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 });
      }),
    );
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} onUnavailable={onUnavailable} />);
    expect(await screen.findByText("This review is no longer available.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/server had a problem/i)).not.toBeInTheDocument();
    await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(1);
  });

  it("without an onUnavailable handler it still renders safely", async () => {
    server.use(http.get(R, () => HttpResponse.json(errorEnvelope("nf", [{ code: "NOT_FOUND", message: "x" }]), { status: 404 })));
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    expect(await screen.findByText("This review is no longer available.")).toBeInTheDocument();
  });

  it("PUBLISH_FAILED uses neutral wording: no claim about whether anything reached Google", async () => {
    server.use(http.get(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "PUBLISH_FAILED", approved_text: "x", publish_error: null }))))));
    renderWithClient(<ReplyWorkflowPanel review={makeReview()} />);
    expect(await screen.findByText("Google did not confirm the reply as successfully published.")).toBeInTheDocument();
    expect(screen.getByText(/you can retry publishing, or edit the reply first/i)).toBeInTheDocument();
    expect(screen.queryByText(/nothing was published|not published|no reply was created|wasn.t published/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry Publish" })).toBeInTheDocument();
  });

  it("CONFLICT keeps its explicit explanation and its Edit → Approve → Publish instruction", async () => {
    server.use(http.get(R, () => HttpResponse.json(envelope(replyStatus(makeReply({ workflow_status: "CONFLICT", approved_text: "Ours" }))))));
    renderWithClient(<ReplyWorkflowPanel review={makeReview({ google_reply_comment: "Theirs" })} />);
    expect(await screen.findByText(/google already has a different reply for this review/i)).toBeInTheDocument();
    expect(screen.getByText(/won.t overwrite it/i)).toBeInTheDocument();
    expect(screen.getByText(/edit it, approve it again, then publish/i)).toBeInTheDocument();
  });
});
