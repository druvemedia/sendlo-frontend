import { test, expect, type BrowserContext, type Page, type Route } from "@playwright/test";

/**
 * One session in several tabs, in a real browser: Web Locks, tab closing and reloading, sessionStorage copied into a
 * duplicated tab, and the IndexedDB fallback. The rules in detail: src/services/__tests__/refresh-tabs.test.ts.
 *
 * TEST INFRASTRUCTURE: every `/api/v1/**` request of every tab is answered by the mock below. It does what auth-service
 * does with replay switched off: each refresh token works once, and one that comes in again ends its session.
 */

const KEY = "sendlo_refresh_token";
const jwt = (claims: object) => `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const claims = (token: string) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());

class Backend {
  sessions = new Map<string, { user: string; current: string; revoked: boolean }>();
  received: string[] = [];
  /** Seconds. Under 60 the app renews before every request. */
  accessLife = 900;
  /** What happens to a refresh: `before` it is handled and before its `answer` is sent. */
  before: (route: Route) => Promise<boolean | void> = async () => {};
  answer: (route: Route) => Promise<boolean | void> = async () => {};
  private count = 0;

  signIn(user: string) {
    const sid = `sid-${user}-${++this.count}`;
    this.sessions.set(sid, { user, current: jwt({ sid, jti: ++this.count }), revoked: false });
    return this.tokens(sid);
  }

  private tokens(sid: string) {
    const { user, current } = this.sessions.get(sid)!;
    const access = jwt({ sub: user, sid, jti: ++this.count, exp: Math.floor(Date.now() / 1000) + this.accessLife });
    return { access_token: access, refresh_token: current, token_type: "bearer", expires_in: this.accessLife };
  }

  session(token: string) {
    return this.sessions.get(claims(token).sid)!;
  }

  async install(context: BrowserContext) {
    await context.route("**/api/v1/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
      const reply = (status: number, data: unknown = null) =>
        route.fulfill({
          status, contentType: "application/json",
          body: JSON.stringify({ success: status < 400, message: "-", data, errors: status < 400 ? [] : [{ code: "UNAUTHORIZED", message: "-" }], metadata: null }),
        }).catch(() => {}); // the tab is gone
      if (path === "/auth/refresh") {
        const { refresh_token: token, ...rest } = request.postDataJSON();
        expect(rest).toEqual({}); // no operation id: replay is off
        this.received.push(token);
        if (await this.before(route)) return;
        const { sid } = claims(token);
        const session = this.sessions.get(sid)!;
        if (session.revoked || session.current !== token) {
          session.revoked = true;
          return reply(401);
        }
        session.current = jwt({ sid, jti: ++this.count });
        const tokens = this.tokens(sid);
        if (await this.answer(route)) return;
        return reply(200, tokens);
      }
      if (path === "/auth/phone/start") return reply(200);
      if (path === "/auth/phone/verify") return reply(200, this.signIn("ravi"));
      const bearer = request.headers().authorization?.slice("Bearer ".length);
      if (path === "/auth/logout" && bearer) {
        this.session(bearer).revoked = true;
        return reply(200);
      }
      if (path === "/auth/me" && bearer) {
        const { sub } = claims(bearer);
        return reply(200, {
          id: sub, name: sub, email: `${sub}@example.com`, phone: "+919876543210", avatar_url: null, is_active: true,
          email_verified: true, phone_verified: true, google_linked: false, onboarding_required: false, created_at: "2026-01-01T00:00:00Z",
        });
      }
      return reply(404);
    });
  }

  /** Holds every refresh at `point` until the returned function is called. */
  hold(point: "before" | "answer") {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    this[point] = () => held;
    return () => {
      this[point] = async () => {};
      release();
    };
  }
}

const stored = (page: Page, storage: "localStorage" | "sessionStorage" = "localStorage") =>
  page.evaluate(([s, key]) => window[s as "localStorage"].getItem(key), [storage, KEY]);
const signedIn = (page: Page) => expect(page.getByRole("navigation").first()).toBeVisible();
const onLogin = (page: Page) => expect(page).toHaveURL(/\/login$/);
const interruption = (page: Page) => page.getByText("The connection dropped while we were keeping you signed in");
const sent = (backend: Backend, times: number) => expect.poll(() => backend.received.length).toBe(times);

/** A context whose browser remembers a session of "asha", and its backend. */
async function remembered(context: BrowserContext) {
  const backend = new Backend();
  await backend.install(context);
  const { refresh_token: token } = backend.signIn("asha");
  const setup = await context.newPage();
  await setup.goto("/login");
  await expect(setup.getByLabel("Mobile number")).toBeVisible(); // the app has looked for a session, and won't use this one
  await setup.evaluate(([key, value]) => { localStorage.setItem(key, value); localStorage.setItem("sendlo_remember", "1"); }, [KEY, token]);
  await setup.close();
  return { backend, token };
}

async function openTab(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto("/settings", { waitUntil: "commit" });
  return page;
}

/** Loads things from the backend without reloading the page. */
async function visitPages(page: Page) {
  await page.getByRole("link", { name: "Instagram", exact: true }).first().click();
  await expect(page).toHaveURL(/\/instagram/);
  await page.getByRole("link", { name: "Billing", exact: true }).first().click();
  await expect(page).toHaveURL(/\/billing/);
}

async function logOut(page: Page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
}

async function signInAsRavi(page: Page, remember = true) {
  await page.getByLabel("Mobile number").fill("98765 43210");
  if (!remember) await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("group", { name: "Verification code" }).locator("input").first().click();
  await page.keyboard.type("123456");
}

test.skip(({ isMobile }) => isMobile, "about tabs, the same on every viewport");

for (const locks of ["Web Locks", "IndexedDB (no Web Locks)"]) {
  test.describe(locks, () => {
    test.beforeEach(async ({ context }) => {
      if (locks !== "Web Locks") {
        await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "locks", { get: () => undefined }));
      }
    });

    test("tabs opened at the same moment renew one after the other", async ({ context }) => {
      const { backend, token } = await remembered(context);
      const pages = await Promise.all(Array.from({ length: 5 }, () => openTab(context)));
      for (const page of pages) await signedIn(page);
      expect(backend.received).toHaveLength(5);
      expect(new Set(backend.received).size).toBe(5);
      expect(backend.session(token)).toMatchObject({ revoked: false, current: await stored(pages[0]) });
    });

    test("a tab closed in the middle of renewing frees the others, which don't send its token again", async ({ context }) => {
      test.setTimeout(75_000); // without Web Locks its lease has to run out (30 s)
      const { backend, token } = await remembered(context);
      const release = backend.hold("answer");
      const a = await openTab(context);
      await sent(backend, 1);
      const b = await openTab(context);
      await b.waitForTimeout(500);
      await a.close();
      await expect(interruption(b)).toBeVisible({ timeout: 45_000 });
      await onLogin(b);
      release();
      expect(backend.received).toEqual([token]);
      expect(backend.session(token).revoked).toBe(false);
    });
  });
}

test("a tab that renews right after another one uses the new token", async ({ context }) => {
  const { backend, token } = await remembered(context);
  backend.accessLife = 30;
  const a = await openTab(context);
  await signedIn(a);
  const b = await openTab(context);
  await signedIn(b);
  // `a` got its tokens before `b` renewed them, and needs new ones for whatever it loads next.
  for (const page of [a, b, a]) {
    const before = backend.received.length;
    await visitPages(page);
    await expect.poll(() => backend.received.length).toBeGreaterThan(before);
  }
  expect(new Set(backend.received).size).toBe(backend.received.length);
  expect(backend.session(token).revoked).toBe(false);
  await signedIn(a);
  await signedIn(b);
});

for (const arrived of [true, false]) {
  test(`reloading while renewing: not sent again until the user asks (${arrived ? "it had arrived" : "it never arrived"})`, async ({ context }) => {
    const { backend, token } = await remembered(context);
    backend.hold(arrived ? "answer" : "before");
    const page = await openTab(context);
    await sent(backend, 1);
    await page.reload();
    await expect(interruption(page)).toBeVisible();
    await onLogin(page);
    await page.reload();
    await expect(interruption(page)).toBeVisible();
    expect(backend.received).toEqual([token]);

    backend.before = backend.answer = async () => {};
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(interruption(page)).toBeHidden();
    expect(backend.received).toEqual([token, token]);
    if (arrived) {
      await onLogin(page); // used up the first time: sign in again
      expect(await stored(page)).toBeNull();
    } else {
      await expect(page).toHaveURL(/\/dashboard$/);
      await signedIn(page);
    }
  });
}

test("a network failure while renewing is not repeated automatically", async ({ context }) => {
  const { backend, token } = await remembered(context);
  backend.answer = async (route) => { await route.abort(); return true; };
  const page = await openTab(context);
  await expect(interruption(page)).toBeVisible();
  await page.waitForTimeout(1500); // longer than the retry there used to be
  expect(backend.received).toEqual([token]);
});

test("signing out while another tab renews: both signed out, nothing saved afterwards", async ({ context }) => {
  const { backend } = await remembered(context);
  const b = await openTab(context);
  await signedIn(b);
  const release = backend.hold("answer");
  const a = await openTab(context);
  await sent(backend, 2);
  await logOut(b);
  await onLogin(b);
  expect(await stored(b)).toBeNull(); // didn't wait for the other tab's request
  release();
  await onLogin(a);
  await a.waitForTimeout(300);
  expect(await stored(a)).toBeNull();
});

test("signing out in one tab signs the others out at once", async ({ context }) => {
  const { backend, token } = await remembered(context);
  const [a, b] = [await openTab(context), await openTab(context)];
  await signedIn(a);
  await signedIn(b);
  await logOut(a);
  await onLogin(a);
  await onLogin(b);
  expect(await stored(b)).toBeNull();
  expect(backend.session(token).revoked).toBe(true);
});

test("another account signs in while an old tab renews: the old tab can't overwrite it", async ({ context }) => {
  const { backend } = await remembered(context);
  const login = await context.newPage();
  await login.goto("/login");
  await expect(login.getByLabel("Mobile number")).toBeVisible();
  const release = backend.hold("answer");
  const old = await openTab(context);
  await sent(backend, 2);
  await signInAsRavi(login);
  await login.waitForTimeout(500);
  release();
  await expect(login).toHaveURL(/\/dashboard$/);
  await onLogin(old);
  const token = (await stored(login))!;
  expect(backend.session(token)).toMatchObject({ user: "ravi", current: token, revoked: false });
  await old.reload();
  expect(backend.session((await stored(old))!).user).toBe("ravi");
});

test("a session that isn't remembered stays in its own tab, and its copy renews in turn", async ({ context }) => {
  const backend = new Backend();
  await backend.install(context);
  backend.accessLife = 30;
  const a = await context.newPage();
  await a.goto("/login");
  await signInAsRavi(a, false);
  await signedIn(a);
  expect(await stored(a)).toBeNull();

  // Like "Duplicate tab": the new tab starts with a copy of this one's sessionStorage.
  const [copy] = await Promise.all([context.waitForEvent("page"), a.evaluate(() => void window.open("/settings"))]);
  await signedIn(copy);
  for (const page of [a, copy, a]) {
    const before = backend.received.length;
    await visitPages(page);
    await expect.poll(() => backend.received.length).toBeGreaterThan(before);
  }
  expect(new Set(backend.received).size).toBe(backend.received.length);
  await expect.poll(async () => (await stored(a, "sessionStorage")) === (await stored(copy, "sessionStorage"))).toBe(true);

  // Someone else signs in, remembered, in a tab of their own. The first tab goes on renewing and leaves that alone.
  const { refresh_token: other } = backend.signIn("meera");
  await a.evaluate(([key, value]) => { localStorage.setItem(key, value); localStorage.setItem("sendlo_remember", "1"); }, [KEY, other]);
  const before = backend.received.length;
  await a.reload();
  await expect.poll(() => backend.received.length).toBeGreaterThan(before);
  await signedIn(a);
  expect(await stored(a)).toBe(other);
  expect([...backend.sessions.values()].every((s) => !s.revoked)).toBe(true);
});

test("a copy that missed a renewal gets the new token from the tab that has it", async ({ context }) => {
  const backend = new Backend();
  await backend.install(context);
  const { refresh_token: token } = backend.signIn("asha");
  const a = await context.newPage();
  await a.goto("/login");
  await expect(a.getByLabel("Mobile number")).toBeVisible();
  await a.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, token]);
  await a.goto("/settings");
  await signedIn(a);
  const copy = await context.newPage();
  await copy.goto("/login");
  await expect(copy.getByLabel("Mobile number")).toBeVisible();
  await copy.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, token]); // as duplicated too early
  await copy.goto("/settings");
  await signedIn(copy);
  expect(backend.received).toHaveLength(2);
  expect(new Set(backend.received).size).toBe(2);
});

for (const remember of [true, false]) {
  test(`signing in again after a lost answer: a duplicated tab doesn't send the old token (remember: ${remember})`, async ({ context }) => {
    const backend = new Backend();
    await backend.install(context);
    const { refresh_token: token } = backend.signIn("asha");
    const open = async () => {
      const page = await context.newPage();
      await page.goto("/login");
      await expect(page.getByLabel("Mobile number")).toBeVisible();
      await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, token]);
      return page;
    };
    const [a, copy] = [await open(), await open()];
    backend.answer = async (route) => { await route.abort(); return true; };
    for (const page of [a, copy]) {
      await page.goto("/settings");
      await expect(interruption(page)).toBeVisible();
      await onLogin(page);
    }
    backend.answer = async () => {};
    await signInAsRavi(a, remember);
    await signedIn(a);
    const own = (await stored(a, remember ? "localStorage" : "sessionStorage"))!;

    await copy.reload();
    await expect(interruption(copy)).toBeVisible();
    await copy.goto("/settings");
    await expect(interruption(copy)).toBeVisible();
    expect(backend.received).toEqual([token]);
    expect(backend.session(token).revoked).toBe(false);

    expect(backend.session(own)).toMatchObject({ user: "ravi", current: own, revoked: false });
    await a.reload(); // the new session renews as usual
    await expect.poll(() => backend.received).toEqual([token, own]);
    await a.goto("/settings");
    await signedIn(a);
    expect(backend.session(own).revoked).toBe(false);
  });
}

test("a copy with nobody left to ask signs itself out instead of sending the used token", async ({ context }) => {
  const backend = new Backend();
  await backend.install(context);
  const { refresh_token: token } = backend.signIn("asha");
  const a = await context.newPage();
  await a.goto("/login");
  await expect(a.getByLabel("Mobile number")).toBeVisible();
  await a.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, token]);
  await a.goto("/settings");
  await signedIn(a);
  await a.evaluate(([key, value]) => sessionStorage.setItem(key, value), [KEY, token]); // as if it never heard of it
  await a.reload();
  await onLogin(a);
  expect(backend.received).toEqual([token]);
  expect(backend.session(token).revoked).toBe(false);
});
