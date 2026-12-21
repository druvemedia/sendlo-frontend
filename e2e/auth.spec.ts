import { test, expect, type Page, type Route } from "@playwright/test";

/**
 * Sign-in by code (auth-service on backend `main`): unified sign-in and sign-up, recovery, the retired password and sign-up routes and the
 * public deletion page, in a real browser on both projects (Desktop Chrome and Pixel 7).
 *
 * TEST INFRASTRUCTURE: every `/api/v1/**` request is answered by the mock below, which follows the backend contract
 * (`auth-service/app/api/v1/auth.py`, envelope `{success,message,data,errors,metadata}`). A request the test didn't
 * expect is answered 404 and recorded, and each test asserts the list of auth calls it made.
 */

/** A structurally valid JWT that never expires, so the app doesn't refresh it on the way into `/dashboard`. */
const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";
const TOKENS = { access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh", token_type: "bearer", expires_in: 900 };
const USER = {
  id: "u-1", name: "Asha", email: "asha@example.com", phone: "+919876543210", avatar_url: null, is_active: true,
  email_verified: true, phone_verified: true, google_linked: false, apple_linked: false,
  onboarding_required: false,
};
const NEW_USER = { ...USER, name: "Sendlo user", email: null, email_verified: false, onboarding_required: true };

type Reply = { status: number; body: unknown };
const ok = (data: unknown = null): Reply => ({ status: 200, body: { success: true, message: "ok", data, errors: [], metadata: null } });
const fail = (status: number, code: string): Reply => ({
  status,
  body: { success: false, message: code, data: null, errors: [{ code, message: code }], metadata: null },
});

class AuthMock {
  /** POST bodies sent to `/auth/*`, in order. */
  calls: Array<{ path: string; body: unknown }> = [];
  /** Requests nothing in the test expected. */
  unexpected: string[] = [];
  /** What `GET /auth/me` answers. */
  user: typeof USER | typeof NEW_USER = USER;
  private queues = new Map<string, Reply[]>();

  constructor(private deletionInfo: "on" | "off" = "off") {}

  /** Answers for a POST path, in turn; the last one repeats. */
  on(path: string, ...replies: Reply[]) {
    this.queues.set(path, replies);
    return this;
  }

  async install(page: Page) {
    await page.route("**/api/v1/**", (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^.*\/api\/v1/, "");
    const reply = (r: Reply) => route.fulfill({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });

    if (req.method() === "POST" && path.startsWith("/auth/")) {
      const short = path.slice("/auth".length);
      const queue = this.queues.get(short);
      if (queue) {
        this.calls.push({ path: short, body: req.postDataJSON() });
        if (short === "/email/change/verify" && queue[0].status === 200) this.user = USER;
        return reply(queue.length > 1 ? queue.shift()! : queue[0]);
      }
    }
    if (path === "/auth/public/deletion-request/info") {
      return reply(
        this.deletionInfo === "on"
          ? ok({ summary: "Deleting your account removes it.", timeline: [], cancellation_window_days: 7, review_deadline_days: 14, billing: "", categories: [], retention_notice: null, support_contact: null })
          : fail(404, "NOT_FOUND"),
      );
    }
    if (path === "/auth/me" && req.method() === "GET") return reply(ok(this.user));
    if (path === "/auth/me" && req.method() === "PATCH") {
      this.calls.push({ path: "PATCH /me", body: req.postDataJSON() });
      this.user = { ...this.user, ...req.postDataJSON() };
      return reply(ok(this.user));
    }
    if (path === "/auth/refresh" && req.method() === "POST") return reply(ok(TOKENS));
    this.unexpected.push(`${req.method()} ${path}`);
    return reply(fail(404, "NOT_FOUND"));
  }

  paths() {
    return this.calls.map((c) => c.path);
  }
}

async function enterCode(page: Page, code: string) {
  await page.getByRole("group", { name: "Verification code" }).locator("input").first().click();
  await page.keyboard.type(code);
}

async function noPasswordAnywhere(page: Page) {
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/password/i);
}

test.describe("sign-in by code", () => {
  test("mobile number → code → signed in, with no password anywhere", async ({ page }) => {
    const mock = new AuthMock().on("/phone/start", ok()).on("/phone/verify", ok(TOKENS));
    await mock.install(page);
    await page.goto("/login");
    await noPasswordAnywhere(page);

    await page.getByLabel("Mobile number").fill("98765 43210");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
    await expect(page.getByText("+91 98765 43210")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Resend code in 0:/ })).toBeDisabled();
    await noPasswordAnywhere(page);
    await enterCode(page, "123456");

    await expect(page).toHaveURL(/\/dashboard/);
    expect(mock.calls[0]).toEqual({ path: "/phone/start", body: { phone: "+919876543210" } });
    expect(mock.calls[1].body).toMatchObject({ phone: "+919876543210", code: "123456" });
    expect(mock.paths()).toEqual(["/phone/start", "/phone/verify"]);
    expect(await page.evaluate(() => localStorage.getItem("sendlo_refresh_token"))).toBe("e2e-refresh");
  });

  test("an expired code locks the boxes until a new code is sent; the wrong-code answer is never retried", async ({ page }) => {
    const mock = new AuthMock()
      .on("/phone/start", ok())
      .on("/phone/verify", fail(401, "OTP_EXPIRED"), ok(TOKENS));
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "111111");

    await expect(page.getByText("That code has expired. Request a new one.")).toBeVisible();
    await expect(page.getByRole("group", { name: "Verification code" }).locator("input").first()).toBeDisabled();
    await page.getByRole("button", { name: "Resend code" }).click();
    await expect(page.getByRole("group", { name: "Verification code" }).locator("input").first()).toBeEnabled();
    await enterCode(page, "222222");
    await expect(page).toHaveURL(/\/dashboard/);
    expect(mock.paths()).toEqual(["/phone/start", "/phone/verify", "/phone/start", "/phone/verify"]);
  });

  test("a daily code limit is explained and the number stays editable", async ({ page }) => {
    const mock = new AuthMock().on("/phone/start", fail(429, "OTP_DAILY_LIMIT"));
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByText("You've reached today's limit for codes. Try again tomorrow.")).toBeVisible();
    await expect(page.getByLabel("Mobile number")).toBeEditable();
    expect(mock.unexpected).toEqual([]);
  });

  test("a non-Indian number is refused before any request", async ({ page }) => {
    const mock = new AuthMock();
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("+44 7911 123456");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.getByText(/Indian/).first()).toBeVisible();
    expect(mock.calls).toEqual([]);
  });

  test("an account with an open deletion request: the right code says it can't sign in, and links to the request", async ({ page }) => {
    const mock = new AuthMock("on").on("/phone/start", ok()).on("/phone/verify", fail(401, "UNAUTHORIZED"));
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "123456");
    await expect(page.getByText("This number can't sign in right now.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Check or cancel the request" })).toHaveAttribute("href", "/account-deletion");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("a new number", () => {
  test("mobile → SMS code → name and email → email code → dashboard, on the same screen as signing in", async ({ page }) => {
    const mock = new AuthMock()
      .on("/phone/start", ok())
      .on("/phone/verify", ok(TOKENS))
      .on("/email/change/start", ok())
      .on("/email/change/verify", ok());
    mock.user = NEW_USER;
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "111111");

    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByLabel("Name")).toHaveValue("");
    await noPasswordAnywhere(page);
    await page.getByLabel("Name").fill("Asha");
    await page.getByLabel("Email address").fill("asha@example.com");
    await page.getByRole("button", { name: "Continue" }).click();
    await enterCode(page, "222222");

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    expect(mock.calls.map((c) => [c.path, c.body])).toEqual([
      ["/phone/start", { phone: "+919876543210" }],
      ["/phone/verify", { phone: "+919876543210", code: "111111", device_id: expect.any(String) }],
      ["PATCH /me", { name: "Asha" }],
      ["/email/change/start", { new_email: "asha@example.com" }],
      ["/email/change/verify", { code: "222222" }],
    ]);
  });

  test("leaving in the middle: opening the app again returns to the unfinished setup", async ({ page }) => {
    const mock = new AuthMock().on("/phone/start", ok()).on("/phone/verify", ok(TOKENS));
    mock.user = NEW_USER;
    await mock.install(page);
    await page.goto("/login");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "111111");
    await expect(page).toHaveURL(/\/welcome$/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByLabel("Email address")).toBeVisible();
  });
});

test.describe("account recovery by code", () => {
  test("email → email code → new mobile number → SMS code → signed in", async ({ page }) => {
    const mock = new AuthMock()
      .on("/recovery/request", ok())
      .on("/recovery/verify", ok({ recovery_token: "t1", expires_in: 900 }))
      .on("/recovery/phone/request", ok())
      .on("/recovery/phone/verify", ok(TOKENS));
    await mock.install(page);
    await page.goto("/recover");
    await noPasswordAnywhere(page);

    await page.getByLabel("Email address").fill("asha@example.com");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "111111");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByRole("button", { name: "Send code" }).click();
    await enterCode(page, "222222");

    await expect(page).toHaveURL(/\/dashboard/);
    expect(mock.calls.map((c) => [c.path, c.body])).toEqual([
      ["/recovery/request", { email: "asha@example.com" }],
      ["/recovery/verify", { email: "asha@example.com", code: "111111" }],
      ["/recovery/phone/request", { recovery_token: "t1", phone: "+919876543210" }],
      ["/recovery/phone/verify", { recovery_token: "t1", code: "222222", device_id: expect.any(String) }],
    ]);
  });
});

test.describe("retired routes and public pages", () => {
  for (const [from, to] of [
    ["/forgot-password", /\/recover$/],
    ["/reset-password", /\/recover$/],
    ["/register", /\/login$/],
    ["/register/verify", /\/login$/],
    ["/register/set-password", /\/login$/],
  ] as const) {
    test(`${from} lands on its replacement`, async ({ page }) => {
      await new AuthMock().install(page);
      await page.goto(from);
      await expect(page).toHaveURL(to);
      await noPasswordAnywhere(page);
    });
  }

  test("/account-deletion opens with no session, directly and after a reload", async ({ page }) => {
    const mock = new AuthMock("on");
    await mock.install(page);
    await page.goto("/account-deletion");
    const link = page.getByRole("link", { name: "Request deletion, or check or cancel a request" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", /\/api\/v1\/auth\/public\/deletion$/);
    await page.reload();
    await expect(link).toBeVisible();
    await expect(page).toHaveURL(/\/account-deletion$/);
    expect(mock.unexpected).toEqual([]);
  });

  test("sign-in and recovery never scroll sideways", async ({ page }) => {
    await new AuthMock().install(page);
    for (const url of ["/login", "/recover", "/account-deletion"]) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, url).toBeLessThanOrEqual(clientWidth);
    }
  });
});
