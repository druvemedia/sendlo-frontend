import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { envelope, errorEnvelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import { clearDeletionReceipt, readDeletionReceipt, saveDeletionReceipt } from "@/lib/accountDeletion";
import type { DeletionInfo, DeletionRequestView } from "@/types/accountDeletion";

/* Sendlo V1.1 account deletion (auth-service): the wording comes from the backend, the owner re-verifies, one
 * request per click, the session is dropped locally after success, and nothing is ever called "deleted" before the
 * backend says so. */

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/settings",
  useSearchParams: () => new URLSearchParams(""),
}));

import { SettingsDeleteAccountPanel } from "@/components/settings/settings-delete-account-panel";
import AccountDeletionPage from "@/app/(auth)/account-deletion/page";

const AUTH = "http://localhost/api/v1/auth";

const INFO: DeletionInfo = {
  summary: "Deleting your account permanently removes your Sendlo account and your access to it.",
  timeline: ["You can cancel for 7 days from the moment you submit."],
  cancellation_window_days: 7,
  review_deadline_days: 14,
  billing: "Auto-renewing subscriptions are stopped when deletion starts.",
  categories: [
    { code: "account_access", label: "Account access", outcome: "access_revoked", note: null },
    { code: "google_business_profile", label: "Google Business Profile data", outcome: "retained", note: "Kept as history." },
    { code: "automations", label: "Automations", outcome: "deleted", note: null },
  ],
  retention_notice: "Some records are kept as the law requires.",
  support_contact: null,
};

function view(over: Partial<DeletionRequestView> = {}): DeletionRequestView {
  return {
    id: "del-1", status: "PENDING", channel: "IN_APP", requested_at: "2026-12-14T10:00:00+00:00",
    cancel_until: "2026-12-21T10:00:00+00:00", deadline_at: "2026-12-28T10:00:00+00:00", approved_at: null,
    rejected_at: null, rejection_reason_code: null, cancelled_at: null, deletion_started_at: null, completed_at: null,
    can_cancel: true, server_time: "2026-12-14T10:00:00+00:00",
    progress: [
      { code: "account_access", label: "Account access", state: "scheduled" },
      { code: "automations", label: "Automations", state: "failed" },
    ],
    ...over,
  };
}

const posts: Array<{ path: string; body: unknown }> = [];

function serve(info: "ok" | "off" = "ok") {
  server.use(
    http.get(`${AUTH}/public/deletion-request/info`, () =>
      info === "ok" ? HttpResponse.json(envelope(INFO)) : HttpResponse.json(errorEnvelope("Not found"), { status: 404 })),
    http.get(`${AUTH}/me`, () => HttpResponse.json(envelope({ id: "u-1", name: "Asha", email: "asha@example.com" }))),
  );
}

function onCreate(respond: () => Response | Promise<Response>) {
  server.use(
    http.post(`${AUTH}/me/deletion-request`, async ({ request }) => {
      posts.push({ path: new URL(request.url).pathname, body: await request.json() });
      return respond();
    }),
  );
}

async function fillPasswordAndConfirm(password = "s3cret!") {
  await userEvent.type(await screen.findByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("checkbox", { name: /requests deletion of my Sendlo account/ }));
}

beforeEach(() => {
  posts.length = 0;
  replace.mockClear();
  clearDeletionReceipt();
  setAuthenticated();
});
afterEach(() => vi.restoreAllMocks());

describe("Settings → Delete account", () => {
  it("renders nothing while the backend has the feature switched off (404)", async () => {
    serve("off");
    const { container } = renderWithClient(<SettingsDeleteAccountPanel />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("shows the backend's wording and per-category outcome, and says what is NOT being deleted", async () => {
    serve();
    renderWithClient(<SettingsDeleteAccountPanel />);
    expect(await screen.findByText(INFO.summary)).toBeInTheDocument();
    const categories = screen.getByRole("list", { name: "Data categories" });
    expect(categories).toHaveTextContent("Google Business Profile dataKept as a historical record — not accessible to you or to any new account");
    expect(categories).toHaveTextContent("Account accessAccess removed");
    expect(categories).toHaveTextContent("AutomationsDeleted");
    expect(screen.getByText(/doesn't delete your Google, Instagram or WhatsApp accounts/)).toBeInTheDocument();
    expect(screen.getByText(INFO.retention_notice as string)).toBeInTheDocument();
  });

  it("needs the confirmation and a credential before it can be sent", async () => {
    serve();
    renderWithClient(<SettingsDeleteAccountPanel />);
    const submit = await screen.findByRole("button", { name: "Request account deletion" });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Password"), "s3cret!");
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /requests deletion of my Sendlo account/ }));
    expect(submit).toBeEnabled();
  });

  it("sends one request with the password and reason, then hands over without claiming anything is deleted", async () => {
    serve();
    let release!: () => void;
    onCreate(() => new Promise((r) => { release = () => r(HttpResponse.json(envelope(view()), { status: 202 })); }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await fillPasswordAndConfirm();
    await userEvent.type(screen.getByLabelText(/Why are you leaving/), "Too busy");
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    const pending = await screen.findByRole("button", { name: "Sending request…" });
    expect(pending).toBeDisabled();
    await userEvent.click(pending);
    release();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/account-deletion"));
    expect(posts).toEqual([{ path: "/api/v1/auth/me/deletion-request", body: { password: "s3cret!", reason: "Too busy" } }]);
    expect(readDeletionReceipt()?.request.id).toBe("del-1");
  });

  it("a wrong password is reported once — never silently re-sent after a token refresh", async () => {
    serve();
    onCreate(() => HttpResponse.json(errorEnvelope("Password is incorrect"), { status: 401 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await fillPasswordAndConfirm("wrong");
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    expect(await screen.findByText("That password or code isn't right. Check it and try again.")).toBeInTheDocument();
    expect(posts).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
    expect(readDeletionReceipt()).toBeNull();
  });

  it("re-verifies a passwordless account with an emailed code", async () => {
    serve();
    let otpSent = 0;
    server.use(http.post(`${AUTH}/me/deletion-request/otp`, () => {
      otpSent++;
      return HttpResponse.json(envelope(null, "A verification code was sent"), { status: 202 });
    }));
    onCreate(() => HttpResponse.json(envelope(view()), { status: 202 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await userEvent.click(await screen.findByRole("radio", { name: /A code sent to my email/ }));
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(await screen.findByText("A code was sent to asha@example.com.")).toBeInTheDocument();
    expect(otpSent).toBe(1);
    await userEvent.type(screen.getByLabelText("Verification code"), "123456");
    await userEvent.click(screen.getByRole("checkbox", { name: /requests deletion of my Sendlo account/ }));
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0].body).toEqual({ otp_code: "123456" });
  });

  it("explains rate limiting", async () => {
    serve();
    onCreate(() => HttpResponse.json(errorEnvelope("Too many requests"), { status: 429 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await fillPasswordAndConfirm();
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument();
  });

  it("when the backend can't confirm enforcement (503), says nothing changed and keeps the session (D1)", async () => {
    serve();
    const msg = "Account deletion is temporarily unavailable. Please try again later.";
    onCreate(() => HttpResponse.json(errorEnvelope(msg, [{ code: "TEMPORARILY_UNAVAILABLE", message: msg }]), { status: 503 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await fillPasswordAndConfirm();
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    expect(await screen.findByText(/Sendlo can't accept deletion requests right now\. Nothing was changed/)).toBeInTheDocument();
    expect(posts).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
    expect(readDeletionReceipt()).toBeNull();
    expect(useAuthStore.getState().status).toBe("authenticated");
    // The owner can send it again — one click, one request.
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    await waitFor(() => expect(posts).toHaveLength(2));
  });

  it("limits the reason to the backend's 500 characters before a code is sent or spent (D3)", async () => {
    serve();
    let otpSent = 0;
    server.use(http.post(`${AUTH}/me/deletion-request/otp`, () => {
      otpSent++;
      return HttpResponse.json(envelope(null, "A verification code was sent"), { status: 202 });
    }));
    onCreate(() => HttpResponse.json(envelope(view()), { status: 202 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await userEvent.click(await screen.findByRole("radio", { name: /A code sent to my email/ }));
    await userEvent.type(screen.getByLabelText("Verification code"), "123456");
    await userEvent.click(screen.getByRole("checkbox", { name: /requests deletion of my Sendlo account/ }));
    const reason = screen.getByLabelText(/Why are you leaving/);
    const submit = screen.getByRole("button", { name: "Request account deletion" });
    const sendCode = screen.getByRole("button", { name: "Email me a code" });

    fireEvent.change(reason, { target: { value: "x".repeat(501) } });
    expect(reason).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Keep it to 500 characters or fewer \(now 501\)/)).toBeInTheDocument();
    expect(submit).toBeDisabled();
    expect(sendCode).toBeDisabled();
    await userEvent.click(submit);
    await userEvent.click(sendCode);
    expect(posts).toHaveLength(0);
    expect(otpSent).toBe(0);

    // Counted like the backend: trimmed, in characters (code points) — 500 emoji are 1000 UTF-16 units but fit.
    fireEvent.change(reason, { target: { value: `  ${"🙂".repeat(500)}  ` } });
    expect(screen.getByText("500 / 500 characters")).toBeInTheDocument();
    expect(submit).toBeEnabled();
    expect(sendCode).toBeEnabled();
    await userEvent.click(submit);
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0].body).toEqual({ otp_code: "123456", reason: "🙂".repeat(500) });
  });

  it("a reason refused by the backend is explained as a reason problem, not a missing credential", async () => {
    serve();
    onCreate(() => HttpResponse.json(errorEnvelope("Reason must be at most 500 characters", [{ field: "reason", message: "too_long" }]), { status: 422 }));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await fillPasswordAndConfirm();
    await userEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    expect(await screen.findByText(/Your reason is too long — keep it to 500 characters or fewer\./)).toBeInTheDocument();
    expect(screen.queryByText("Enter your password, or a verification code from your email.")).not.toBeInTheDocument();
  });

  it("names the code problem the backend reports", async () => {
    serve();
    let answer: { status: number; code: string } = { status: 401, code: "OTP_EXPIRED" };
    onCreate(() => HttpResponse.json(errorEnvelope("x", [{ code: answer.code, message: "x" }]), { status: answer.status }));
    server.use(http.post(`${AUTH}/me/deletion-request/otp`, () =>
      HttpResponse.json(errorEnvelope("Please wait", [{ code: "OTP_COOLDOWN", message: "Please wait" }]), { status: 429 })));
    renderWithClient(<SettingsDeleteAccountPanel />);
    await userEvent.click(await screen.findByRole("radio", { name: /A code sent to my email/ }));
    await userEvent.type(screen.getByLabelText("Verification code"), "123456");
    await userEvent.click(screen.getByRole("checkbox", { name: /requests deletion of my Sendlo account/ }));
    const submit = screen.getByRole("button", { name: "Request account deletion" });
    await userEvent.click(submit);
    expect(await screen.findByText("That code has expired. Send a new code, then try again.")).toBeInTheDocument();
    answer = { status: 429, code: "OTP_ATTEMPTS_EXCEEDED" };
    await userEvent.click(submit);
    expect(await screen.findByText("Too many incorrect codes. Send a new code, then try again.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(await screen.findByText("A code was sent a moment ago. Wait a minute before asking for another.")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("/account-deletion", () => {
  it("after a request: drops the local session, shows the backend's status and never says 'deleted'", async () => {
    serve();
    tokenStorage.write("refresh-token", true);
    // Received "a minute from now", so the few ms this test takes can't tip the floor below 7 days.
    saveDeletionReceipt(view(), Date.now() + 60_000);
    renderWithClient(<AccountDeletionPage />);
    expect(await screen.findByRole("heading", { name: "Account deletion requested" })).toBeInTheDocument();
    expect(screen.getByText("Requested — awaiting review")).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent("7 days, 0 hours left to cancel");
    expect(within(screen.getByRole("list", { name: "Progress" })).getByText("Delayed — our team is on it")).toBeInTheDocument();
    expect(screen.queryByText("Account deleted")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check the status or cancel the request" }))
      .toHaveAttribute("href", "http://localhost/api/v1/auth/public/deletion");
    await waitFor(() => expect(useAuthStore.getState().status).toBe("unauthenticated"));
    expect(tokenStorage.read()).toBeNull();
  });

  it("without a request in this tab: links to the hosted page to request, check or cancel, and claims no status", async () => {
    serve();
    renderWithClient(<AccountDeletionPage />);
    expect(await screen.findByRole("link", { name: "Request deletion, or check or cancel a request" }))
      .toHaveAttribute("href", "http://localhost/api/v1/auth/public/deletion");
    expect(screen.getByText(/without signing in/)).toBeInTheDocument();
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(screen.queryByText(/Account deletion requested|Account deleted|Requested — awaiting review/)).not.toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe("authenticated");
  });

  it("works with no session at all (a direct visit or a refresh — the receipt is never persisted)", async () => {
    serve();
    useAuthStore.getState().clear();
    tokenStorage.clear();
    let meCalls = 0;
    server.use(http.get(`${AUTH}/me`, () => { meCalls++; return HttpResponse.json(errorEnvelope("Unauthorized"), { status: 401 }); }));
    renderWithClient(<AccountDeletionPage />);
    expect(await screen.findByRole("link", { name: "Request deletion, or check or cancel a request" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/login");
    expect(meCalls).toBe(0);
    expect(replace).not.toHaveBeenCalled();
  });

  it("says the feature isn't available when the backend has it off", async () => {
    serve("off");
    renderWithClient(<AccountDeletionPage />);
    expect(await screen.findByText("Account deletion isn't available right now.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Check the status/ })).not.toBeInTheDocument();
  });
});
