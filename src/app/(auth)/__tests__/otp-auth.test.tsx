import { describe, it, expect, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../../../../test/msw/server";
import { envelope, renderWithClient, setAuthenticated } from "@/test/gmb-test-utils";
import { useAuthStore } from "@/store/authStore";
import { useRegistrationStore } from "@/store/registrationStore";
import { tokenStorage } from "@/lib/tokenStorage";

/* Sign-in, sign-up, recovery and contact changes by verification code (auth-service). */

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
  usePathname: () => "/login",
}));
vi.mock("@/components/auth/google-button", () => ({ GoogleButton: () => null }));

import LoginPage from "@/app/(auth)/login/page";
import RecoverPage from "@/app/(auth)/recover/page";
import RegisterStartPage from "@/app/(auth)/register/page";
import RegisterVerifyPage from "@/app/(auth)/register/verify/page";
import AddEmailPage from "@/app/(auth)/register/add-identifier/page";
import RegisterCompletePage from "@/app/(auth)/register/complete/page";
import { ChangeIdentifierDialog } from "@/components/settings/change-identifier-dialog";
import { SettingsSecurityPanel } from "@/components/settings/settings-security-panel";

const AUTH = "http://localhost/api/v1/auth";
const TOKENS = { access_token: "access", refresh_token: "refresh", token_type: "bearer", expires_in: 900 };

const calls: Array<{ path: string; body: Record<string, unknown> | null }> = [];

function failure(status: number, code: string, message = "server wording") {
  return HttpResponse.json(
    { success: false, message, data: null, errors: [{ code, message }], metadata: null },
    { status }
  );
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
  useRegistrationStore.getState().reset();
  useAuthStore.setState({ status: "unauthenticated" });
  tokenStorage.clear();
  server.use(http.get(`${AUTH}/public/deletion-request/info`, () => failure(404, "NOT_FOUND")));
});

describe("Log in", () => {
  it("signs in with a mobile number and the code sent to it", async () => {
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [ok(TOKENS)] });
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
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [() => failure(401, "OTP_EXPIRED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "098765 43210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByText("+91 98765 43210");
    await enterCode("123456");
    await userEvent.click(await screen.findByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[2]).toEqual({ path: "/login/otp/request", body: { phone: "+919876543210" } });
  });

  it("never asks for a password", () => {
    const { container } = renderWithClient(<LoginPage />);
    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(container).not.toHaveTextContent(/password/i);
  });

  it("doesn't claim that the number has an account", async () => {
    serve({ "/login/otp/request": [ok()] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText(/is your Sendlo number, we sent it/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use your email instead" })).toHaveAttribute("href", "/recover");
  });

  it("clears a wrong code and allows another try, sent once each", async () => {
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [() => failure(401, "OTP_INVALID"), ok(TOKENS)] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("000000");
    expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    await enterCode("123456");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(paths()).toEqual(["/login/otp/request", "/login/otp/verify", "/login/otp/verify"]);
  });

  it("after too many attempts only a new code helps, and it can be requested at once", async () => {
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [() => failure(429, "OTP_ATTEMPTS_EXCEEDED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("button", { name: /^Resend code in/ })).toBeDisabled();
    await enterCode("000000");
    await screen.findByText(/Too many incorrect attempts/);
    for (const box of screen.getAllByRole("textbox")) expect(box).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(paths().filter((p) => p === "/login/otp/request")).toHaveLength(2));
    await waitFor(() => expect(screen.getAllByRole("textbox")[0]).toBeEnabled());
  });

  it("an expired code locks the field; a new code is the only way on, sent at once", async () => {
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [() => failure(401, "OTP_EXPIRED"), ok(TOKENS)] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("button", { name: /^Resend code in 0:/ })).toBeDisabled();
    await enterCode("123456");
    expect(await screen.findByText("That code has expired. Request a new one.")).toBeInTheDocument();
    for (const box of screen.getAllByRole("textbox")) expect(box).toBeDisabled();
    expect(paths()).toEqual(["/login/otp/request", "/login/otp/verify"]); // never re-sent by itself

    await userEvent.click(screen.getByRole("button", { name: "Resend code" }));
    await waitFor(() => expect(screen.getAllByRole("textbox")[0]).toBeEnabled());
    await enterCode("654321");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it("explains the code-request limits and stays where the user is", async () => {
    serve({ "/login/otp/request": [() => failure(429, "OTP_DAILY_LIMIT")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText("You've reached today's limit for codes. Try again tomorrow.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Enter the code" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Mobile number")).toBeEnabled();
  });

  it("a resend inside the server's cooldown says to wait", async () => {
    serve({ "/login/otp/request": [ok(), () => failure(429, "OTP_COOLDOWN")], "/login/otp/verify": [() => failure(401, "OTP_EXPIRED")] });
    renderWithClient(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { name: "Enter the code" });
    await enterCode("123456"); // expired: unlocks Resend before the 60-second countdown ends
    await userEvent.click(await screen.findByRole("button", { name: "Resend code" }));
    expect(await screen.findByText("Please wait a minute before requesting another code.")).toBeInTheDocument();
  });

  it("a right code for an account that can't sign in isn't called a wrong code", async () => {
    serve({ "/login/otp/request": [ok()], "/login/otp/verify": [() => failure(401, "UNAUTHORIZED", "Invalid credentials")] });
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
    { name: "log in", label: "Mobile number", button: "Send code", open: () => <LoginPage /> },
    { name: "sign up", label: "Mobile number", button: "Continue", open: () => <RegisterStartPage /> },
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

describe("Sign up", () => {
  it("starts with a name and a mobile number", async () => {
    serve({ "/register/start": [ok({ registration_id: "r1", next_step: "verify_otp" })] });
    renderWithClient(<RegisterStartPage />);
    await userEvent.type(screen.getByLabelText("Name"), "Asha");
    await userEvent.type(screen.getByLabelText("Mobile number"), "asha@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter a valid 10-digit Indian mobile number")).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await userEvent.clear(screen.getByLabelText("Mobile number"));
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/register/verify"));
    expect(calls[0].body).toEqual({ name: "Asha", phone: "+919876543210" });
    expect(useRegistrationStore.getState()).toMatchObject({ step: "verify_otp", pendingChannel: "phone" });
  });

  it("goes phone → email → done, and creates the account without a password", async () => {
    serve({
      "/register/verify-otp": [
        ok({ registration_id: "r1", next_step: "add_missing_identifier" }),
        ok({ registration_id: "r1", next_step: "complete" }),
      ],
      "/register/add-identifier": [ok()],
      "/register/complete": [ok(TOKENS)],
    });
    useRegistrationStore.getState().start({ registrationId: "r1", channel: "phone", value: "+919876543210" });

    const first = renderWithClient(<RegisterVerifyPage />);
    expect(screen.getByText("+91 98765 43210")).toBeInTheDocument();
    await enterCode("111111");
    await waitFor(() => expect(useRegistrationStore.getState().step).toBe("add_missing_identifier"));
    first.unmount();

    const second = renderWithClient(<AddEmailPage />);
    await userEvent.type(screen.getByLabelText("Email address"), "asha@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    await waitFor(() => expect(useRegistrationStore.getState().pendingChannel).toBe("email"));
    second.unmount();

    const third = renderWithClient(<RegisterVerifyPage />);
    await enterCode("222222");
    await waitFor(() => expect(useRegistrationStore.getState().step).toBe("complete"));
    third.unmount();

    const fourth = renderWithClient(<RegisterCompletePage />);
    expect(await screen.findByText("Workspace created")).toBeInTheDocument();
    const complete = calls.filter((c) => c.path === "/register/complete");
    expect(complete).toHaveLength(1);
    expect(complete[0].body).toEqual({ registration_id: "r1", device_id: expect.any(String) });
    expect(tokenStorage.read()).toBe("refresh");

    // On to the dashboard. The registration is cleared only after leaving: clearing it first sent the step back to
    // "start", and RegisterLayout then replaced the URL with /register instead.
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"), { timeout: 5000 });
    expect(useRegistrationStore.getState().step).toBe("done");
    fourth.unmount();
    expect(useRegistrationStore.getState()).toMatchObject({ step: "start", registrationId: null });
  });

  it("sends someone who already has an account to log in", async () => {
    serve({ "/register/verify-otp": [() => failure(409, "ACCOUNT_EXISTS")] });
    useRegistrationStore.getState().start({ registrationId: "r1", channel: "phone", value: "+919876543210" });
    renderWithClient(<RegisterVerifyPage />);
    await enterCode("111111");
    expect(await screen.findByRole("link", { name: "Log in instead" })).toHaveAttribute("href", "/login");
  });

  it("an email that already has an account offers recovery or a different email", async () => {
    serve({ "/register/verify-otp": [() => failure(409, "ACCOUNT_EXISTS")] });
    useRegistrationStore.getState().start({ registrationId: "r1", channel: "phone", value: "+919876543210" });
    useRegistrationStore.getState().setPending({ channel: "email", value: "asha@example.com" });
    renderWithClient(<RegisterVerifyPage />);
    await enterCode("222222");
    expect(await screen.findByRole("link", { name: "Recover it instead" })).toHaveAttribute("href", "/recover");
    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(useRegistrationStore.getState().step).toBe("add_missing_identifier");
    expect(paths()).toEqual(["/register/verify-otp"]);
  });

  it("explains a limit on sign-up codes without leaving the form", async () => {
    serve({ "/register/start": [() => failure(429, "OTP_COOLDOWN")] });
    renderWithClient(<RegisterStartPage />);
    await userEvent.type(screen.getByLabelText("Name"), "Asha");
    await userEvent.type(screen.getByLabelText("Mobile number"), "9876543210");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Please wait a minute before requesting another code.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("offers a retry when creating the account fails for a passing reason", async () => {
    serve({ "/register/complete": [() => failure(500, "INTERNAL_ERROR"), ok(TOKENS)] });
    useRegistrationStore.getState().start({ registrationId: "r1", channel: "email", value: "a@b.co" });
    renderWithClient(<RegisterCompletePage />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Workspace created")).toBeInTheDocument();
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
