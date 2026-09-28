import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The real Base UI popover can't open in jsdom (it needs layout) — same established workaround
// `gmb-location-switcher.test.tsx`/`timezone-select.test.tsx` already use, needed here because the
// schedule dialog's timezone field is `GmbTimezoneSelect`, built on the same `Combobox`/`Popover`.
vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));
// GMB-10H-4: `PostView` (rendered by the "through the real PostDetail" describe block below) now reads
// `useGmbParams()`, which needs a real Next.js App Router context — same established mock
// `gmb-posts.test.tsx`/`post-detail.test.tsx` already use for the same reason.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/gmb",
  useSearchParams: () => new URLSearchParams("account=acc-1&section=posts&location=loc-1"),
}));

import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeContext, makePost, makeSchedule, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { PostDetail } from "@/components/gmb/post-detail";
import { PostSchedule } from "@/components/gmb/post-schedule";
import { qk } from "@/lib/queryKeys";
import type { GmbPost, GmbPostSchedule } from "@/types/gmb";

const SCHEDULE_URL = `${GMB_BASE}/gmb/posts/post-1/schedule`;
const CONTEXT_URL = `${GMB_BASE}/gmb/locations/loc-1/context`;
const POST_URL = `${GMB_BASE}/gmb/posts/post-1`;

function renderSchedule(over: Partial<GmbPost> = {}) {
  const post = makePost({ id: "post-1", gmb_location_id: "loc-1", post_type: "UPDATE", workflow_status: "APPROVED", schedule: null, ...over });
  const utils = renderWithClient(<PostSchedule post={post} />);
  utils.client.setQueryData(qk.gmbPost(post.id), post);
  return { ...utils, post };
}

async function fillForm(date: string, time: string) {
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: date } });
  fireEvent.change(screen.getByLabelText("Time"), { target: { value: time } });
  await userEvent.click(screen.getByRole("button", { name: /schedule timezone/i }));
  const search = await screen.findByRole("combobox");
  await userEvent.type(search, "New York");
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
  await userEvent.click(screen.getByRole("option", { name: /America\/New York/i }));
}

beforeEach(() => {
  setAuthenticated();
  server.use(http.get(CONTEXT_URL, () => HttpResponse.json(envelope(makeContext({ time_zone: null })))));
});
afterEach(() => server.events.removeAllListeners());

describe("PostSchedule — eligibility display", () => {
  it("APPROVED Update post with no schedule: shows the Schedule action", () => {
    renderSchedule({ workflow_status: "APPROVED", post_type: "UPDATE" });
    expect(screen.getByRole("button", { name: /schedule for later/i })).toBeInTheDocument();
  });

  it("non-APPROVED Update post: no Schedule action, shows an explanation", () => {
    renderSchedule({ workflow_status: "GENERATED", post_type: "UPDATE" });
    expect(screen.queryByRole("button", { name: /schedule for later/i })).not.toBeInTheDocument();
    expect(screen.getByText(/approve this post to schedule it/i)).toBeInTheDocument();
  });

  it("renders nothing at all for a non-Update post (mirrors Publish's own suppression)", () => {
    const { container } = renderSchedule({ workflow_status: "APPROVED", post_type: "OFFER" });
    expect(container).toBeEmptyDOMElement();
  });

  it("an active SCHEDULED schedule: shows status, local time/timezone, and Reschedule + Cancel", () => {
    renderSchedule({ schedule: makeSchedule({ status: "SCHEDULED", scheduled_for_local: "2026-10-05T14:30", time_zone: "Asia/Kolkata", utc_offset: "+05:30" }) });
    expect(screen.getByText("Scheduled")).toBeInTheDocument();
    expect(screen.getByText(/2026-10-05 14:30/)).toBeInTheDocument();
    expect(screen.getByText(/\+05:30/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reschedule/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancel schedule/i })).toBeInTheDocument();
  });

  it.each(["PUBLISHING", "PUBLISHED", "FAILED", "UNKNOWN", "MISSED"] as const)(
    "%s: shows the status but no Reschedule/Cancel (not modifiable)",
    (status) => {
      renderSchedule({ schedule: makeSchedule({ status }) });
      expect(screen.queryByRole("button", { name: /reschedule/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /cancel schedule/i })).not.toBeInTheDocument();
    },
  );

  it("a FAILED schedule's failure_message is shown verbatim, never a fabricated explanation", () => {
    renderSchedule({ schedule: makeSchedule({ status: "FAILED", failure_message: "Google did not confirm the post as submitted" }) });
    expect(screen.getByText("Google did not confirm the post as submitted")).toBeInTheDocument();
  });
});

describe("PostSchedule — create flow", () => {
  it("opens the dialog with date/time/timezone fields", async () => {
    renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    expect(await screen.findByRole("dialog", { name: /schedule this post/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toBeInTheDocument();
    expect(screen.getByLabelText("Time")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /schedule timezone/i })).toBeInTheDocument();
  });

  it("valid submit sends exactly scheduled_for_local + time_zone, then closes and patches the post cache from the response — no extra GET", async () => {
    let body: unknown;
    const getSpy = vi.fn(() => HttpResponse.json(envelope(makePost({ id: "post-1" }))));
    server.use(
      http.post(SCHEDULE_URL, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(makeSchedule({ status: "SCHEDULED", scheduled_for_local: "2026-10-05T14:30", time_zone: "America/New_York" }), "Post scheduled"));
      }),
      http.get(POST_URL, getSpy),
    );
    const { client } = renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));

    await waitFor(() => expect(body).toEqual({ scheduled_for_local: "2026-10-05T14:30", time_zone: "America/New_York" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule?.status).toBe("SCHEDULED");
    expect(getSpy).not.toHaveBeenCalled();
  });

  it("shows a loading state and disables the submit control while pending (no duplicate submissions)", async () => {
    let resolveIt!: (v: Response) => void;
    server.use(http.post(SCHEDULE_URL, () => new Promise((resolve) => (resolveIt = resolve))));
    renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));

    const pending = await screen.findByRole("button", { name: /scheduling…/i });
    expect(pending).toBeDisabled();
    resolveIt(HttpResponse.json(envelope(makeSchedule())));
  });

  it("422 shows a banner and preserves the entered date/time/timezone", async () => {
    server.use(http.post(SCHEDULE_URL, () => HttpResponse.json(errorEnvelope("Validation failed", [{ code: "VALIDATION_ERROR", message: "The scheduled time must be at least 5 minutes in the future" }]), { status: 422 })));
    renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/at least 5 minutes/i);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toHaveValue("2026-10-05");
    expect(screen.getByLabelText("Time")).toHaveValue("14:30");
  });

  it("409 shows a conflict-specific message, disables resubmission, and never blindly retries", async () => {
    const postSpy = vi.fn(async () => HttpResponse.json(errorEnvelope("This post already has an active schedule; reschedule or cancel it"), { status: 409 }));
    server.use(
      http.post(SCHEDULE_URL, postSpy),
      http.get(POST_URL, () => HttpResponse.json(envelope(makePost({ id: "post-1", schedule: makeSchedule() })))),
    );
    const { client } = renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));

    expect(await screen.findByText(/schedule changed/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^schedule$/i })).toBeDisabled();
    expect(postSpy).toHaveBeenCalledTimes(1);
    // The hook's own onError resync path already ran — the post cache reflects the fresh server state.
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule).not.toBeNull());
  });

  it("a 429 uses the existing rate-limit copy", async () => {
    server.use(http.post(SCHEDULE_URL, () => HttpResponse.json(errorEnvelope("Too many requests. Limit is 10 per 60s."), { status: 429 })));
    renderSchedule();
    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many requests/i);
  });
});

describe("PostSchedule — reschedule flow", () => {
  const existing: Partial<GmbPostSchedule> = { status: "SCHEDULED", scheduled_for_local: "2026-10-05T14:30", time_zone: "America/New_York", version: 2 };

  it("prefills date/time/timezone from the existing schedule", async () => {
    renderSchedule({ schedule: makeSchedule(existing) });
    await userEvent.click(screen.getByRole("button", { name: /reschedule/i }));
    await screen.findByRole("dialog", { name: /reschedule this post/i });
    expect(screen.getByLabelText("Date")).toHaveValue("2026-10-05");
    expect(screen.getByLabelText("Time")).toHaveValue("14:30");
    expect(screen.getByRole("button", { name: /schedule timezone/i })).toHaveTextContent("America/New York");
  });

  it("submits the exact current version, patches the cache from the response", async () => {
    let body: unknown;
    server.use(
      http.put(SCHEDULE_URL, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope(makeSchedule({ ...existing, scheduled_for_local: "2026-10-06T09:00", version: 3 }), "Schedule updated"));
      }),
    );
    const { client } = renderSchedule({ schedule: makeSchedule(existing) });
    await userEvent.click(screen.getByRole("button", { name: /reschedule/i }));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-10-06" } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "09:00" } });
    await userEvent.click(screen.getByRole("button", { name: /^reschedule$/i }));

    await waitFor(() => expect(body).toEqual({ scheduled_for_local: "2026-10-06T09:00", time_zone: "America/New_York", version: 2 }));
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule?.version).toBe(3));
  });

  it("409 (stale version) resyncs instead of blindly retrying", async () => {
    const putSpy = vi.fn(async () => HttpResponse.json(errorEnvelope("The schedule was changed by someone else; reload it and try again"), { status: 409 }));
    server.use(
      http.put(SCHEDULE_URL, putSpy),
      http.get(POST_URL, () => HttpResponse.json(envelope(makePost({ id: "post-1", schedule: makeSchedule({ ...existing, version: 5 }) })))),
    );
    const { client } = renderSchedule({ schedule: makeSchedule(existing) });
    await userEvent.click(screen.getByRole("button", { name: /reschedule/i }));
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-10-06" } });
    await userEvent.click(screen.getByRole("button", { name: /^reschedule$/i }));

    expect(await screen.findByText(/schedule changed/i)).toBeInTheDocument();
    expect(putSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule?.version).toBe(5));
  });
});

describe("PostSchedule — cancel flow", () => {
  it("requires confirmation before cancelling — no DELETE fires from the Cancel click alone", async () => {
    const deleteSpy = vi.fn(() => HttpResponse.json(envelope(makeSchedule({ status: "CANCELLED" }))));
    server.use(http.delete(SCHEDULE_URL, deleteSpy));
    renderSchedule({ schedule: makeSchedule({ status: "SCHEDULED" }) });
    await userEvent.click(screen.getByRole("button", { name: /cancel schedule/i }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("confirming cancel calls DELETE and writes null into the post's schedule field (never the CANCELLED object)", async () => {
    server.use(http.delete(SCHEDULE_URL, () => HttpResponse.json(envelope(makeSchedule({ status: "CANCELLED" }), "Schedule cancelled"))));
    const { client } = renderSchedule({ schedule: makeSchedule({ status: "SCHEDULED" }) });
    await userEvent.click(screen.getByRole("button", { name: /cancel schedule/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^cancel schedule$/i }));

    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule).toBeNull());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows a perceivable loading state while pending", async () => {
    // `ConfirmDialog` always shows its own generic "Working…" label while `loading` (see its own
    // source — it overrides ANY passed `confirmLabel` during loading, the same established behaviour
    // every other caller in this app already gets, e.g. `automation-status.tsx`'s grant/revoke).
    let resolveIt!: (v: Response) => void;
    server.use(http.delete(SCHEDULE_URL, () => new Promise((resolve) => (resolveIt = resolve))));
    renderSchedule({ schedule: makeSchedule({ status: "SCHEDULED" }) });
    await userEvent.click(screen.getByRole("button", { name: /cancel schedule/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^cancel schedule$/i }));

    expect(await screen.findByRole("button", { name: /working…/i })).toBeDisabled();
    resolveIt(HttpResponse.json(envelope(makeSchedule({ status: "CANCELLED" }))));
  });

  it("409 (already publishing) resyncs and displays the resulting state", async () => {
    server.use(
      http.delete(SCHEDULE_URL, () => HttpResponse.json(errorEnvelope("This post is already being published by its schedule and cannot be cancelled"), { status: 409 })),
      http.get(POST_URL, () => HttpResponse.json(envelope(makePost({ id: "post-1", schedule: makeSchedule({ status: "PUBLISHING" }) })))),
    );
    const { client } = renderSchedule({ schedule: makeSchedule({ status: "SCHEDULED" }) });
    await userEvent.click(screen.getByRole("button", { name: /cancel schedule/i }));
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: /^cancel schedule$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already being published/i);
    await waitFor(() => expect((client.getQueryData(qk.gmbPost("post-1")) as GmbPost).schedule?.status).toBe("PUBLISHING"));
  });
});

describe("PostSchedule — end-to-end through the real PostDetail (reactive display)", () => {
  it("after a successful schedule create, the detail view visually shows the new SCHEDULED state", async () => {
    server.use(
      http.get(POST_URL, () => HttpResponse.json(envelope(makePost({ id: "post-1", gmb_location_id: "loc-1", workflow_status: "APPROVED", schedule: null })))),
      http.post(SCHEDULE_URL, () => HttpResponse.json(envelope(makeSchedule({ status: "SCHEDULED", scheduled_for_local: "2026-10-05T14:30", time_zone: "America/New_York" }), "Post scheduled"))),
    );
    renderWithClient(<PostDetail postId="post-1" locationId="loc-1" backHref="/gmb" onUnavailable={vi.fn()} />);
    await screen.findByRole("button", { name: /schedule for later/i });

    await userEvent.click(screen.getByRole("button", { name: /schedule for later/i }));
    await screen.findByRole("dialog");
    await fillForm("2026-10-05", "14:30");
    await userEvent.click(screen.getByRole("button", { name: /^schedule$/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Scheduled")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reschedule/i })).toBeInTheDocument();
  });
});
