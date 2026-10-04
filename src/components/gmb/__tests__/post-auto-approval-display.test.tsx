import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, makeAccount, makeAutomation, makeLocation, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { AutoApprovedBadge } from "@/components/gmb/workflow-status-badge";
import { HOLD_REASON_FALLBACK, HOLD_REASON_MESSAGES, holdReasonMessage } from "@/lib/gmbPostAutomation";
import type { GmbPost } from "@/types/gmb";

// GMB-12H-2: "Auto-approved" and "Held for your review" on posts.

let search = "account=acc-1&section=posts&location=loc-1";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams(search),
}));

import { PostDetail } from "@/components/gmb/post-detail";
import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

const P = `${GMB_BASE}/gmb/posts/post-1`;

async function openDetail(over: Partial<GmbPost>) {
  server.use(http.get(P, () => HttpResponse.json(envelope(makePost(over)))));
  renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/gmb?section=posts" onUnavailable={vi.fn()} />);
  await screen.findByRole("heading", { level: 2 });
}

beforeEach(() => {
  search = "account=acc-1&section=posts&location=loc-1";
  setAuthenticated();
});
afterEach(() => server.events.removeAllListeners());

describe("Auto-approved", () => {
  it("AUTOMATION_RULE renders 'Auto-approved' next to the real workflow status", async () => {
    await openDetail({ workflow_status: "APPROVED", approved_by: "AUTOMATION_RULE", approved_body: "Approved text body here." });
    expect(screen.getByText("Auto-approved")).toBeInTheDocument();
    expect(screen.getAllByText("Approved").length).toBeGreaterThan(0); // the actual status is still shown
  });

  it.each([["OWNER"], [null], [undefined]] as const)("approved_by=%s never renders 'Auto-approved'", async (by) => {
    await openDetail({ workflow_status: "APPROVED", approved_by: by, approved_body: "Approved text body here." });
    expect(screen.queryByText("Auto-approved")).not.toBeInTheDocument();
  });

  it("the shared badge renders only for AUTOMATION_RULE", () => {
    const { rerender } = render(<AutoApprovedBadge approvedBy="AUTOMATION_RULE" />);
    expect(screen.getByText("Auto-approved")).toBeInTheDocument();
    for (const by of ["OWNER", null, undefined, "SOMETHING_NEW"]) {
      rerender(<AutoApprovedBadge approvedBy={by} />);
      expect(screen.queryByText("Auto-approved")).not.toBeInTheDocument();
    }
  });

  it("the posts list shows 'Auto-approved' and 'Held for your review' on the right rows", async () => {
    const pageResponse = (items: GmbPost[]) =>
      HttpResponse.json({ success: true, message: "ok", data: items, errors: [], metadata: { request_id: "r", page: 1, page_size: 20, total: items.length } });
    server.use(
      http.get(`${GMB_BASE}/gmb/accounts`, () => HttpResponse.json(envelope([makeAccount()]))),
      http.get(`${GMB_BASE}/gmb/accounts/acc-1/locations`, () => HttpResponse.json(envelope([makeLocation({ enabled: true })]))),
      http.get(`${GMB_BASE}/gmb/locations/loc-1/posts`, () =>
        pageResponse([
          makePost({ id: "p-auto", workflow_status: "APPROVED", approved_by: "AUTOMATION_RULE", body: "Automatic one body text.", approved_body: "Automatic one body text." }),
          makePost({ id: "p-held", workflow_status: "GENERATED", automation_hold_reason: "IMAGE_UNAVAILABLE", body: "Held one body text here." }),
          makePost({ id: "p-plain", workflow_status: "GENERATED", body: "Plain manual post body." }),
        ]),
      ),
      http.get(`${GMB_BASE}/gmb/locations/:id/context`, () => HttpResponse.json(envelope(null))),
      http.get(`${GMB_BASE}/gmb/locations/:id/automation`, () => HttpResponse.json(envelope(makeAutomation()))),
    );
    renderWithClient(<GmbWorkspace />);
    await screen.findByText("Automatic one body text.");
    expect(screen.getAllByText("Auto-approved")).toHaveLength(1);
    expect(screen.getAllByText("Held for your review")).toHaveLength(1);
  });
});

describe("Held for your review", () => {
  it("renders the human-readable explanation, never the raw code", async () => {
    await openDetail({ workflow_status: "GENERATED", automation_hold_reason: "IMAGE_UNAVAILABLE" });
    expect(screen.getByText("Held for your review")).toBeInTheDocument();
    expect(screen.getByText(HOLD_REASON_MESSAGES.IMAGE_UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByText(/IMAGE_UNAVAILABLE/)).not.toBeInTheDocument();
  });

  it("an unknown future code falls back to the safe generic sentence", async () => {
    await openDetail({ workflow_status: "GENERATED", automation_hold_reason: "SOME_FUTURE_CODE" });
    expect(screen.getByText(HOLD_REASON_FALLBACK)).toBeInTheDocument();
    expect(screen.queryByText(/SOME_FUTURE_CODE/)).not.toBeInTheDocument();
  });

  it("is not shown once the post is no longer a draft (e.g. the owner approved it)", async () => {
    await openDetail({ workflow_status: "APPROVED", approved_by: "OWNER", automation_hold_reason: "IMAGE_UNAVAILABLE", approved_body: "Approved text body here." });
    expect(screen.queryByText("Held for your review")).not.toBeInTheDocument();
  });

  it("every known backend hold code has its own message, and none is empty", () => {
    const known = [
      "AUTOMATION_DISABLED", "AUTOMATION_NOT_ENABLED", "CONSENT_UNAVAILABLE", "UNVALIDATED_SOURCE", "DRAFT_EDITED",
      "CONTENT_INVALID", "PROMPT_INJECTION", "CTA_INVALID", "IMAGE_UNAVAILABLE", "IMAGE_NOT_PUBLISHABLE",
      "CONSENT_REVOKED", "SERIES_MANUAL",
    ];
    expect(Object.keys(HOLD_REASON_MESSAGES).sort()).toEqual([...known].sort());
    for (const code of known) {
      const msg = holdReasonMessage(code)!;
      expect(msg.length).toBeGreaterThan(20);
      expect(msg).not.toBe(HOLD_REASON_FALLBACK);
      expect(msg).not.toMatch(/[A-Z]{2,}_[A-Z]/); // never a raw code
    }
    expect(holdReasonMessage(null)).toBeNull();
    expect(holdReasonMessage(undefined)).toBeNull();
  });
});
