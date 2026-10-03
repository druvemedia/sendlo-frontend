import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makePost, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { LIVE_ACTION_REASON_MESSAGES } from "@/lib/gmbErrors";
import type { GmbPost } from "@/types/gmb";

// GMB-12H-1: "Update on Google" / "Unpublish from Google" on an already-published post.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=posts&location=loc-1"),
}));

import { PostDetail, PUBLISHED_EDIT_WARNING } from "@/components/gmb/post-detail";

const P = `${GMB_BASE}/gmb/posts/post-1`;
const seen: string[] = [];
const count = (entry: string) => seen.filter((s) => s === entry).length;

const LIVE: Partial<GmbPost> = {
  workflow_status: "PUBLISHED",
  approved_title: "Live title",
  approved_body: "The text that is live on Google now.",
  approved_cta_text: null,
  published_at: "2026-10-01T10:00:00Z",
  can_update_on_google: true,
  can_unpublish_from_google: true,
};

async function open(over: Partial<GmbPost> = LIVE) {
  server.use(http.get(P, () => HttpResponse.json(envelope(makePost(over)))));
  const utils = renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/gmb?section=posts" onUnavailable={vi.fn()} />);
  await screen.findByRole("heading", { level: 2 });
  return utils;
}
const btn = (name: string | RegExp) => screen.queryByRole("button", { name });

beforeEach(() => {
  seen.length = 0;
  setAuthenticated();
  server.events.on("request:start", ({ request }) => seen.push(`${request.method} ${new URL(request.url).pathname.replace("/api/v1/gmb", "")}`));
});
afterEach(() => server.events.removeAllListeners());

describe("published post — warning and eligibility", () => {
  it("warns that ordinary editing does not change the post already on Google", async () => {
    await open();
    expect(screen.getByText(PUBLISHED_EDIT_WARNING)).toBeInTheDocument();
    expect(btn("Edit post")).toBeInTheDocument();
  });

  it("shows both live actions only when the backend says they are allowed", async () => {
    await open();
    expect(btn("Update on Google")).toBeEnabled();
    expect(btn("Unpublish from Google")).toBeEnabled();
  });

  it.each([
    ["flags false", { ...LIVE, can_update_on_google: false, can_unpublish_from_google: false }],
    ["flags absent (older backend)", { ...LIVE, can_update_on_google: undefined, can_unpublish_from_google: undefined }],
  ])("PUBLISHED with %s → no live actions (never derived from the status)", async (_, over) => {
    await open(over);
    expect(btn("Update on Google")).not.toBeInTheDocument();
    expect(btn("Unpublish from Google")).not.toBeInTheDocument();
    expect(btn("Edit post")).toBeInTheDocument();
  });

  it("update and unpublish are independent flags", async () => {
    await open({ ...LIVE, post_type: "UPDATE", can_update_on_google: false, can_unpublish_from_google: true });
    expect(btn("Update on Google")).not.toBeInTheDocument();
    expect(btn("Unpublish from Google")).toBeInTheDocument();
  });

  it.each(["APPROVED", "PUBLISH_FAILED", "PUBLISH_UNKNOWN"] as const)("%s never shows live actions", async (status) => {
    await open({ workflow_status: status, approved_body: "Approved text body here." });
    expect(btn("Update on Google")).not.toBeInTheDocument();
    expect(btn("Unpublish from Google")).not.toBeInTheDocument();
  });

  it("UNPUBLISHED: labelled, edit-only, no publish/approve/live actions", async () => {
    await open({ workflow_status: "UNPUBLISHED", approved_body: "Old live text.", google_deleted_at: "2026-10-02T09:00:00Z" });
    expect(screen.getAllByText(/removed from google/i).length).toBeGreaterThan(0);
    expect(btn("Edit post")).toBeInTheDocument();
    for (const name of [/publish to google/i, /retry/i, /approve/i, "Update on Google", "Unpublish from Google"]) {
      expect(btn(name)).not.toBeInTheDocument();
    }
  });
});

describe("Update on Google", () => {
  it("prefills from the live content and sends the complete payload to google-update", async () => {
    let sent: unknown = null;
    server.use(
      http.post(`${P}/google-update`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(
          envelope(makePost({ ...LIVE, approved_body: "Updated live text for Google.", google_updated_at: "2026-10-03T08:00:00Z" })),
        );
      }),
    );
    const user = userEvent.setup();
    await open();
    await user.click(btn("Update on Google")!);

    const body = screen.getByLabelText("Post text") as HTMLTextAreaElement;
    expect(body.value).toBe("The text that is live on Google now.");
    await user.clear(body);
    await user.type(body, "Updated live text for Google.");
    await user.click(screen.getByRole("button", { name: "Update on Google" }));

    await waitFor(() => expect(count("POST /posts/post-1/google-update")).toBe(1));
    expect(sent).toEqual({
      title: "Live title",
      body: "Updated live text for Google.",
      cta_text: null,
      cta_action_type: null,
      cta_url: null,
    });
    expect(count("PUT /posts/post-1")).toBe(0);
    expect(count("POST /posts/post-1/publish")).toBe(0);
    expect(await screen.findByText("Updated live text for Google.")).toBeInTheDocument();
  });

  it("renders the backend reason deterministically and keeps the typed text", async () => {
    server.use(
      http.post(`${P}/google-update`, () =>
        HttpResponse.json(
          errorEnvelope("Google could not be reached", [
            { code: "EXTERNAL_SERVICE_ERROR", message: "Google could not be reached", reason: "GOOGLE_UNAVAILABLE" },
          ]),
          { status: 502 },
        ),
      ),
    );
    const user = userEvent.setup();
    await open();
    await user.click(btn("Update on Google")!);
    const body = screen.getByLabelText("Post text") as HTMLTextAreaElement;
    await user.clear(body);
    await user.type(body, "My carefully typed new live text.");
    await user.click(screen.getByRole("button", { name: "Update on Google" }));

    expect(await screen.findByText(LIVE_ACTION_REASON_MESSAGES.GOOGLE_UNAVAILABLE)).toBeInTheDocument();
    expect((screen.getByLabelText("Post text") as HTMLTextAreaElement).value).toBe("My carefully typed new live text.");
    expect(count("POST /posts/post-1/google-update")).toBe(1); // never retried automatically
  });
});

describe("Unpublish from Google", () => {
  it("asks for confirmation; cancelling sends nothing", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(btn("Unpublish from Google")!);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/remove this post from google\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/can't be undone/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(count("DELETE /posts/post-1/google")).toBe(0);
  });

  it("confirming sends exactly one DELETE and shows the UNPUBLISHED state", async () => {
    server.use(
      http.delete(`${P}/google`, () =>
        HttpResponse.json(
          envelope(makePost({ ...LIVE, workflow_status: "UNPUBLISHED", can_update_on_google: false, can_unpublish_from_google: false, google_deleted_at: "2026-10-03T09:00:00Z" })),
        ),
      ),
    );
    const user = userEvent.setup();
    await open();
    await user.click(btn("Unpublish from Google")!);
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Unpublish from Google" }));

    await waitFor(() => expect(count("DELETE /posts/post-1/google")).toBe(1));
    expect((await screen.findAllByText(/removed from google/i)).length).toBeGreaterThan(0);
    expect(btn("Unpublish from Google")).not.toBeInTheDocument();
  });

  it("a failure shows the reason copy and re-reads the post once", async () => {
    server.use(
      http.delete(`${P}/google`, () =>
        HttpResponse.json(
          errorEnvelope("denied", [{ code: "EXTERNAL_SERVICE_ERROR", message: "denied", reason: "GOOGLE_PERMISSION_DENIED" }]),
          { status: 502 },
        ),
      ),
    );
    const user = userEvent.setup();
    await open();
    await user.click(btn("Unpublish from Google")!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Unpublish from Google" }));

    expect(await screen.findByText(LIVE_ACTION_REASON_MESSAGES.GOOGLE_PERMISSION_DENIED)).toBeInTheDocument();
    expect(count("DELETE /posts/post-1/google")).toBe(1);
    await waitFor(() => expect(count("GET /posts/post-1")).toBe(2)); // initial read + one resync
    expect(btn("Unpublish from Google")).toBeInTheDocument(); // still PUBLISHED
  });
});
