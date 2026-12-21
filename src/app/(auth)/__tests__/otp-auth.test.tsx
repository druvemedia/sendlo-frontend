import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { envelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";

/* Unified sign-in, finishing sign-up, recovery and contact changes by verification code (auth-service). */

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
  usePathname: () => "/login",
}));
vi.mock("@/components/auth/google-button", () => ({ GoogleButton: () => null }));
const logout = vi.fn();
vi.mock("@/providers/AuthProvider", () => ({ useAuth: () => ({ logout }) }));
vi.mock("@/components/layout/sidebar", () => ({ Sidebar: () => null }));
vi.mock("@/components/layout/topbar", () => ({ Topbar: () => null }));
vi.mock("@/components/layout/mobile-nav-drawer", () => ({ MobileNavDrawer: () => null }));

import LoginPage from "@/app/(auth)/login/page";
import RecoverPage from "@/app/(auth)/recover/page";
import WelcomePage from "@/app/(auth)/welcome/page";
import ProtectedLayout from "@/app/(protected)/layout";
import { ChangeIdentifierDialog } from "@/components/settings/change-identifier-dialog";
import { SettingsSecurityPanel } from "@/components/settings/settings-security-panel";

const AUTH = "http://localhost/api/v1/auth";
/** Never expires, so nothing tries to refresh it. */
const ACCESS = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";
const TOKENS = { access_token: ACCESS, refresh_token: "refresh", token_type: "bearer", expires_in: 900 };

const calls: Array<{ path: string; body: Record<string, unknown> | null }> = [];

function failure(status: number, code: string, message = "server wording") {
  return HttpResponse.json(
    { success: false, message, data: null, errors: [{ code, message }], metadata: null },
    { status }
  );
}

const ME = {
  id: "u1", name: "Asha", email: "asha@example.com", phone: "+919876543210", avatar_url: null, is_active: true,
  email_verified: true, phone_verified: true, google_linked: false, onboarding_required: false, created_at: "2026-12-21T00:00:00Z",
};
const NEW_ME = { ...ME, name: "Sendlo user", email: null, email_verified: false, onboarding_required: true };

/** `GET /auth/me`: each answer in turn; the last one repeats. */
function serveMe(...users: object[]) {
  let n = 0;
  server.use(http.get(`${AUTH}/me`, () => HttpResponse.json(envelope(users[Math.min(n++, users.length - 1)]))));
}

/** Each path answers with its list of responses in turn; the last one repeats. */
function serve(routes: Record<string, Array<() => Response>>) {
  server.use(
    ...Object.entries(routes).map(([path, responses]) => {
      let n = 0;
      return http.post(`${AUTH}${path}`, async ({ request }) => {
        const text = await request.text();
        calls.push({ path, body: text ? JSON.parse(text) : null });
        return responses[Math.min(n++, responses.length - 1)]();
      });
    })
  );
}
const ok = (data: unknown = null) => () => HttpResponse.json(envelope(data));
const paths = () => calls.map((c) => c.path);

async function enterCode(code: string) {
  await userEvent.click(screen.getByRole("group", { name: "Verification code" }).querySelector("input")!);
  await userEvent.paste(code);
}

beforeEach(() => {
  calls.length = 0;
  push.mockClear();
  replace.mockClear();
  logout.mockClear();
  serveMe(ME);
  useAuthStore.setState({ status: "unauthenticated" });
  tokenStorage.clear();
  server.use(http.get(`${AUTH}/public/deletion-request/info`, () => failure(404, "NOT_FOUND")));
});

describe("Sign in or sign up", () => {
  it("signs in with a mobile number and the code sent to it", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [ok(TOKENS)] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "98765 43210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(calls[0].body).toEqual({ phone: "+919876543210" });
    expect(calls[1].body).toMatchObject({ phone: "+919876543210", code: "123456", device_id: expect.any(String) });
    expect(useAuthStore.getState().status).toBe("authenticated");
    expect(tokenStorage.read()).toBe("refresh");
  });

  it("resends to the number the code went to", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(401, "OTP_EXPIRED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "098765 43210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByText("+91 98765 43210");
    await enterCode("123456");
    await userEvent.click(await screen.findByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[2]).toEqual({ path: "/phone/start", body: { phone: "+919876543210" } });
  });

  it("never asks for a password", () => {
    const { container } = renderWithClient(<LoginPage />);
    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(container).not.toHaveTextContent(/password/i);
  });

  it("is one screen for everyone: nothing to choose, no other sign-up page", async () => {
    serve({ "/phone/start": [ok()] });
    renderWithClient(<LoginPage />);
    expect(screen.getByText(/sign in or create an account/)).toBeInTheDocument();
    for (const link of screen.getAllByRole("link")) expect(link).toHaveAttribute("href", "/recover");
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText(/We sent a 6-digit code to/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use your email instead" })).toHaveAttribute("href", "/recover");
  });

  it("a new number goes on to finish setting up", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [ok(TOKENS)] });
    serveMe(NEW_ME);
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/welcome"));
    expect(tokenStorage.read()).toBe("refresh");
  });

  it("is signed in even when the profile can't be read yet", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [ok(TOKENS)] });
    server.use(http.get(`${AUTH}/me`, () => failure(500, "INTERNAL_ERROR")));
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"), { timeout: 10_000 });
  }, 15_000);

  it("a number the account never confirmed is sent to recovery", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(409, "ACCOUNT_EXISTS")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456");
    expect(await screen.findByRole("link", { name: "Sign in with your email first" })).toHaveAttribute("href", "/recover");
    expect(tokenStorage.read()).toBeNull();
  });

  it("clears a wrong code and allows another try, sent once each", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(401, "OTP_INVALID"), ok(TOKENS)] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("000000");
    expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    await enterCode("123456");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(paths()).toEqual(["/phone/start", "/phone/verify", "/phone/verify"]);
  });

  it("after too many attempts only a new code helps, and it can be requested at once", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(429, "OTP_ATTEMPTS_EXCEEDED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("button", { name: /^Resend code in/ })).toBeDisabled();
    await enterCode("000000");
    await screen.findByText(/Too many incorrect attempts/);
    for (const box of screen.getAllByRole("textbox")) expect(box).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(paths().filter((p) => p === "/phone/start")).toHaveLength(2));
    await waitFor(() => expect(screen.getAllByRole("textbox")[0]).toBeEnabled());
  });

  it("an expired code locks the field; a new code is the only way on, sent at once", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(401, "OTP_EXPIRED"), ok(TOKENS)] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("button", { name: /^Resend code in 0:/ })).toBeDisabled();
    await enterCode("123456");
    expect(await screen.findByText("That code has expired. Request a new one.")).toBeInTheDocument();
    for (const box of screen.getAllByRole("textbox")) expect(box).toBeDisabled();
    expect(paths()).toEqual(["/phone/start", "/phone/verify"]); // never re-sent by itself

    await userEvent.click(screen.getByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(screen.getAllByRole("textbox")[0]).toBeEnabled());
    await enterCode("654321");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it("explains the code-request limits and stays where the user is", async () => {
    serve({ "/phone/start": [() => failure(429, "OTP_DAILY_LIMIT")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText("You've reached today's limit for codes. Try again tomorrow.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Enter the code" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Mobile number")).toBeEnabled();
  });

  it("a resend inside the server's cooldown says to wait", async () => {
    serve({ "/phone/start": [ok(), () => failure(429, "OTP_COOLDOWN")], "/phone/verify": [() => failure(401, "OTP_EXPIRED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456"); // expired: unlocks Resend before the 60-second countdown ends
    await userEvent.click(await screen.findByRole("button", { name: "Resend code" }));
    expect(await screen.findByText("Please wait a minute before requesting another code.")).toBeInTheDocument();
  });

  it("a right code for an account that can't sign in isn't called a wrong code", async () => {
    serve({ "/phone/start": [ok()], "/phone/verify": [() => failure(401, "UNAUTHORIZED", "Invalid credentials")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456");
    expect(await screen.findByText("This number can't sign in right now.")).toBeInTheDocument();
    expect(screen.queryByText(/isn't right|Invalid credentials/)).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(tokenStorage.read()).toBeNull();
  });
});

describe("Indian (+91) numbers only", () => {
  const FORMS = [
    { name: "sign in", label: "Mobile number", button: "Send code", open: () => <LoginPage /> },
    {
      name: "change number",
      label: "Phone number",
      button: "Send code",
      open: () => <ChangeIdentifierDialog channel="phone" open onClose={vi.fn()} />,
    },
  ];

  it.each(FORMS)("$name shows +91 and sends nothing for a number it can't accept", async ({ label, button, open }) => {
    setAuthenticated();
    renderWithClient(open());
    const field = screen.getByLabelText(label);
    expect(screen.getByText("+91")).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription("+91");
    for (const [typed, message] of [
      ["+14155552671", "Only Indian (+91) mobile numbers are supported"],
      ["98765", "Enter a valid 10-digit Indian mobile number"],
      ["2212345678", "Enter a valid 10-digit Indian mobile number"],
    ]) {
      await userEvent.clear(field);
      await userEvent.type(field, typed);
      await userEvent.click(screen.getByRole("button", { name: button }));
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    expect(calls).toHaveLength(0);
  });

  it.each(FORMS)("$name doesn't repeat a pasted +91", async ({ label, open }) => {
    setAuthenticated();
    renderWithClient(open());
    await userEvent.click(screen.getByLabelText(label));
    await userEvent.paste("+91 98765 43210");
    expect(screen.getByLabelText(label)).toHaveValue("98765 43210");
  });
});

describe("Finish setting up", () => {
  const fill = async (name: string | null, email: string) => {
    const nameField = await screen.findByLabelText("Name");
    if (name !== null) await userEvent.type(nameField, name);
    await userEvent.type(screen.getByLabelText("Email address"), email);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  };
  const servePatch = () =>
    server.use(
      http.patch(`${AUTH}/me`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        calls.push({ path: "PATCH /me", body });
        return HttpResponse.json(envelope({ ...NEW_ME, ...body }));
      })
    );

  beforeEach(() => {
    setAuthenticated();
    servePatch();
  });

  it("asks for a name and an email, verifies the email, then opens the dashboard", async () => {
    serveMe(NEW_ME, ME);
    serve({ "/email/change/start": [ok()], "/email/change/verify": [ok()] });
    renderWithClient(<WelcomePage />);
    expect(await screen.findByLabelText("Name")).toHaveValue(""); // never "Sendlo user"
    await fill("Asha", "asha@example.com");
    await screen.findByText("We sent a 6-digit code to asha@example.com.");
    await enterCode("222222");
    expect(await screen.findByText("Workspace created")).toBeInTheDocument();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"), { timeout: 5000 });
    expect(calls).toEqual([
      { path: "PATCH /me", body: { name: "Asha" } },
      { path: "/email/change/start", body: { new_email: "asha@example.com" } },
      { path: "/email/change/verify", body: { code: "222222" } },
    ]);
  });

  it("sends nothing until both are filled in", async () => {
    serveMe(NEW_ME);
    renderWithClient(<WelcomePage />);
    await fill(null, "not-an-email");
    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("resumed later: keeps the name, and confirms the number first", async () => {
    serveMe({ ...NEW_ME, name: "Asha" });
    serve({
      "/email/change/start": [() => failure(403, "REAUTHENTICATION_REQUIRED"), ok()],
      "/step-up/request": [ok({ channel: "phone", destination: "+91********10" })],
    });
    renderWithClient(<WelcomePage />);
    expect(await screen.findByLabelText("Name")).toHaveValue("Asha");
    await fill(null, "asha@example.com");
    await screen.findByText("First, enter the code we sent to +91********10.");
    await enterCode("111111");
    await screen.findByText("We sent a 6-digit code to asha@example.com.");
    expect(calls.at(-1)).toEqual({
      path: "/email/change/start",
      body: { new_email: "asha@example.com", otp_code: "111111" },
    });
    expect(paths()).not.toContain("PATCH /me");
  });

  it("an email that already has an account leads to that account, or a different email", async () => {
    serveMe(NEW_ME);
    serve({ "/email/change/start": [ok()], "/email/change/verify": [() => failure(409, "IDENTIFIER_IN_USE")] });
    renderWithClient(<WelcomePage />);
    await fill("Asha", "asha@example.com");
    await screen.findByText("We sent a 6-digit code to asha@example.com.");
    await enterCode("222222");
    expect(await screen.findByRole("link", { name: "Use that account with your number" })).toHaveAttribute("href", "/recover");
    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(await screen.findByLabelText("Email address")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("offers a way out for a wrong number", async () => {
    serveMe(NEW_ME);
    renderWithClient(<WelcomePage />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(logout).toHaveBeenCalledOnce();
  });

  it("isn't shown to a finished account or without a session", async () => {
    serveMe(ME);
    const finished = renderWithClient(<WelcomePage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    finished.unmount();

    useAuthStore.setState({ status: "unauthenticated" });
    renderWithClient(<WelcomePage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("every signed-in page sends an unfinished account here, and leaves others alone", async () => {
    serveMe(NEW_ME);
    const unfinished = renderWithClient(<ProtectedLayout>content</ProtectedLayout>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
    expect(screen.queryByText("content")).not.toBeInTheDocument();
    unfinished.unmount();
    replace.mockClear();

    // Also a backend from before this change, which doesn't send the field.
    serveMe({ ...ME, onboarding_required: undefined });
    renderWithClient(<ProtectedLayout>content</ProtectedLayout>);
    expect(await screen.findByText("content")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("Recover an account", () => {
  async function reachPhoneStep(phone = "9876543210") {
    renderWithClient(<RecoverPage />);
    await userEvent.type(screen.getByLabelText("Email address"), "asha@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByText("If asha@example.com has a Sendlo account, we sent it a 6-digit code.");
    await enterCode("111111");
    await userEvent.type(await screen.findByLabelText("Mobile number"), phone);
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
  }

  it("proves the email, then signs in with a newly verified number", async () => {
    serve({
      "/recovery/request": [ok()],
      "/recovery/verify": [ok({ recovery_token: "t1", expires_in: 900 })],
      "/recovery/phone/request": [ok()],
      "/recovery/phone/verify": [ok(TOKENS)],
    });
    await reachPhoneStep();
    await screen.findByText("We sent a 6-digit code to +91 98765 43210.");
    await enterCode("222222");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(calls.map((c) => c.body)).toEqual([
      { email: "asha@example.com" },
      { email: "asha@example.com", code: "111111" },
      { recovery_token: "t1", phone: "+919876543210" },
      { recovery_token: "t1", code: "222222", device_id: expect.any(String) },
    ]);
  });

  it("accepts only an Indian number", async () => {
    serve({ "/recovery/request": [ok()], "/recovery/verify": [ok({ recovery_token: "t1", expires_in: 900 })] });
    await reachPhoneStep("+447911123456");
    expect(await screen.findByText("Only Indian (+91) mobile numbers are supported")).toBeInTheDocument();
    expect(paths()).toEqual(["/recovery/request", "/recovery/verify"]);
  });

  it("starts again when the recovery session has run out", async () => {
    serve({
      "/recovery/request": [ok()],
      "/recovery/verify": [ok({ recovery_token: "t1", expires_in: 900 })],
      "/recovery/phone/request": [() => failure(401, "RECOVERY_SESSION_INVALID")],
    });
    await reachPhoneStep();
    expect(await screen.findByText("That took too long, so we have to start again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
  });

  it("a number that belongs to another account is refused with a way on", async () => {
    serve({
      "/recovery/request": [ok()],
      "/recovery/verify": [ok({ recovery_token: "t1", expires_in: 900 })],
      "/recovery/phone/request": [ok()],
      "/recovery/phone/verify": [() => failure(409, "IDENTIFIER_IN_USE")],
    });
    await reachPhoneStep();
    await screen.findByText("We sent a 6-digit code to +91 98765 43210.");
    await enterCode("222222");
    expect(await screen.findByText("This number belongs to another Sendlo account. Use a different number.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Use a different number" }));
    expect(await screen.findByLabelText("Mobile number")).toBeInTheDocument();
  });
});

describe("Change the sign-in number", () => {
  it("asks for a code to the current contact first when the sign-in isn't recent", async () => {
    setAuthenticated();
    const onClose = vi.fn();
    serve({
      "/phone/change/start": [() => failure(403, "REAUTHENTICATION_REQUIRED"), ok()],
      "/step-up/request": [ok({ channel: "phone", destination: "+91******10" })],
      "/phone/change/verify": [ok()],
    });
    renderWithClient(<ChangeIdentifierDialog channel="phone" open onClose={onClose} />);
    await userEvent.type(screen.getByLabelText("Phone number"), "9123456789");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText("First, enter the code we sent to +91******10.")).toBeInTheDocument();
    await enterCode("111111");
    await screen.findByText("Sent to +91 91234 56789.");
    await enterCode("222222");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls).toEqual([
      { path: "/phone/change/start", body: { new_phone: "+919123456789" } },
      { path: "/step-up/request", body: null },
      { path: "/phone/change/start", body: { new_phone: "+919123456789", otp_code: "111111" } },
      { path: "/phone/change/verify", body: { code: "222222" } },
    ]);
  });

  it("sends a wrong code once — never again after a token refresh, which would use up attempts", async () => {
    setAuthenticated();
    serve({ "/email/change/start": [ok()], "/email/change/verify": [() => failure(401, "OTP_INVALID")] });
    renderWithClient(<ChangeIdentifierDialog channel="email" open onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("New email address"), "new@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByText("Sent to new@example.com.");
    await enterCode("000000");
    expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeInTheDocument();
    expect(paths().filter((p) => p === "/email/change/verify")).toHaveLength(1);
  });

  it("Settings → Security no longer offers a password", async () => {
    setAuthenticated();
    server.use(
      http.get(`${AUTH}/me`, () => HttpResponse.json(envelope({ id: "u1", email: "a@b.co", phone: null }))),
      http.get(`${AUTH}/sessions`, () => HttpResponse.json(envelope([]))),
      http.get(`${AUTH}/login-history`, () => HttpResponse.json(envelope([])))
    );
    const { container } = renderWithClient(<SettingsSecurityPanel />);
    expect(await screen.findByText("a@b.co")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/password/i);
  });
});
