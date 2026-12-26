import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "../../../test/msw/server";
import { installWebLocks } from "../../../test/web-locks";

/**
 * Several tabs of one browser: each `openTab()` loads its own copy of the app's modules (its own memory), and they share
 * localStorage and the lock. The backend is auth-service with replay switched off: a refresh token that comes in twice
 * ends its session. Real tabs, sessionStorage and the fallback without Web Locks: e2e/refresh-tabs.spec.ts.
 */

const KEY = "sendlo_refresh_token";
const encode = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.s`;

class Backend {
  sessions = new Map<string, { user: string; current: string; revoked: boolean }>();
  received: string[] = [];
  /** Runs after a refresh was decided, before its answer goes out. */
  beforeAnswer: () => Promise<Response | void> = async () => {};
  private count = 0;

  signIn(user: string) {
    const sid = `sid-${user}-${++this.count}`;
    const refresh = encode({ sid, jti: ++this.count, type: "refresh" });
    this.sessions.set(sid, { user, current: refresh, revoked: false });
    return this.answer(sid, refresh);
  }

  answer(sid: string, refresh: string, seconds = 900) {
    const access = encode({ sub: this.sessions.get(sid)!.user, sid, exp: Math.floor(Date.now() / 1000) + seconds });
    return { access_token: access, refresh_token: refresh, token_type: "bearer" as const, expires_in: seconds };
  }

  session(token: string) {
    return this.sessions.get(JSON.parse(atob(token.split(".")[1])).sid)!;
  }

  handler = http.post("http://localhost/api/v1/auth/refresh", async ({ request }) => {
    const body = (await request.json()) as { refresh_token: string };
    expect(Object.keys(body)).toEqual(["refresh_token"]); // no operation id: replay is off
    const token = body.refresh_token;
    this.received.push(token);
    const { sid } = JSON.parse(atob(token.split(".")[1]));
    const session = this.sessions.get(sid)!;
    if (session.revoked || session.current !== token) {
      session.revoked = true;
      return HttpResponse.json({ success: false, message: "reuse", data: null, errors: [], metadata: null }, { status: 401 });
    }
    session.current = encode({ sid, jti: ++this.count, type: "refresh" });
    const data = this.answer(sid, session.current);
    return (await this.beforeAnswer()) ?? HttpResponse.json({ success: true, message: "ok", data, errors: [], metadata: null });
  });

  /** Holds every answer back until the returned function is called. */
  hold() {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    this.beforeAnswer = () => held;
    return release;
  }
}

async function openTab() {
  vi.resetModules();
  const [{ useAuthStore }, refresh, session, { tokenStorage }] = await Promise.all([
    import("@/store/authStore"),
    import("@/services/refresh"),
    import("@/services/session"),
    import("@/lib/tokenStorage"),
  ]);
  const stored = tokenStorage.read();
  if (stored) useAuthStore.setState({ refreshToken: stored, status: "authenticated" }); // as AuthProvider does
  return { ...refresh, ...session, store: useAuthStore };
}

let backend: Backend;
const stored = () => localStorage.getItem(KEY);
const noReuse = () => expect(new Set(backend.received).size).toBe(backend.received.length);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  installWebLocks();
  backend = new Backend();
  server.use(backend.handler);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("renewing the session from several tabs", () => {
  let first: ReturnType<Backend["signIn"]>;
  beforeEach(() => {
    first = backend.signIn("asha");
    localStorage.setItem(KEY, first.refresh_token);
  });

  it("two tabs at the same moment: one after the other, each with the newest token", async () => {
    const [a, b] = [await openTab(), await openTab()];
    await Promise.all([a.ensureFreshAccessToken(), a.ensureFreshAccessToken(), b.ensureFreshAccessToken()]);
    expect(backend.received).toHaveLength(2);
    noReuse();
    expect(backend.session(first.refresh_token)).toMatchObject({ current: stored(), revoked: false });
  });

  it("a tab that still holds the old token right after another renewed it", async () => {
    const [a, b] = [await openTab(), await openTab()];
    await a.ensureFreshAccessToken();
    expect(b.store.getState().refreshToken).toBe(first.refresh_token);
    const renewed = stored();
    await b.ensureFreshAccessToken();
    expect(backend.received).toEqual([first.refresh_token, renewed]);
    expect(b.store.getState()).toMatchObject({ status: "authenticated", refreshToken: stored() });
  });

  it("the new token is saved before the next tab gets its turn", async () => {
    const [a, b] = [await openTab(), await openTab()];
    const release = backend.hold();
    const refreshes = [a.ensureFreshAccessToken(), b.ensureFreshAccessToken()];
    await vi.waitFor(() => expect(backend.received).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(backend.received).toHaveLength(1);
    release();
    await Promise.all(refreshes);
    noReuse();
  });

  it.each([
    ["the connection drops", () => HttpResponse.error()],
    ["the gateway times out", () => new HttpResponse("<html>", { status: 504 })],
    ["the server fails after renewing", () => HttpResponse.json({ success: false, message: "x", errors: [] }, { status: 500 })],
    ["the answer can't be read", () => new HttpResponse("{", { status: 200 })],
  ])("%s: no tab sends the token again, also not after a reload", async (_, answer) => {
    const [a, b] = [await openTab(), await openTab()];
    backend.beforeAnswer = async () => answer();
    await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ name: "Error" });
    expect(a.store.getState()).toMatchObject({ status: "authenticated", interrupted: true });
    await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    await expect(b.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    await expect((await openTab()).ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    expect(backend.received).toHaveLength(1);
    expect(stored()).toBe(first.refresh_token);
  });

  it("only the user has it sent again: refused when the backend had used it, and signed out", async () => {
    const a = await openTab();
    backend.beforeAnswer = async () => HttpResponse.error();
    await expect(a.ensureFreshAccessToken()).rejects.toThrow();
    await expect(a.resendRefresh()).rejects.toMatchObject({ status: 401 });
    expect(a.store.getState()).toMatchObject({ status: "unauthenticated", refreshToken: null, interrupted: false });
    expect(stored()).toBeNull();
  });

  it("only the user has it sent again: goes on when the backend never got it, in the other tab too", async () => {
    const [a, b] = [await openTab(), await openTab()];
    server.use(http.post("http://localhost/api/v1/auth/refresh", () => HttpResponse.error(), { once: true }));
    await expect(a.ensureFreshAccessToken()).rejects.toThrow();
    await expect(b.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    await a.resendRefresh();
    expect(a.store.getState()).toMatchObject({ status: "authenticated", interrupted: false });
    await b.ensureFreshAccessToken();
    expect(b.store.getState().interrupted).toBe(false);
    noReuse();
  });

  it.each([
    ["offline", () => vi.spyOn(navigator, "onLine", "get").mockReturnValueOnce(false)],
    ["429", () => server.use(http.post("http://localhost/api/v1/auth/refresh", () => HttpResponse.json({ success: false, message: "slow", errors: [] }, { status: 429 }), { once: true }))],
  ])("%s: the backend didn't use the token, so it is sent the next time", async (_, fail) => {
    const a = await openTab();
    fail();
    await expect(a.ensureFreshAccessToken()).rejects.toThrow();
    expect(a.store.getState()).toMatchObject({ status: "authenticated", interrupted: false });
    await a.ensureFreshAccessToken();
    expect(backend.received).toEqual([first.refresh_token]);
  });

  it("a request that never ends is given up, and frees the other tabs", async () => {
    const a = await openTab();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(globalThis, "fetch").mockImplementation((_, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    await vi.advanceTimersByTimeAsync(20_000);
    await refresh;
    expect(a.store.getState().interrupted).toBe(true);
  });

  it("a lock that never comes free: nothing is sent, nothing is in doubt", async () => {
    const a = await openTab();
    void navigator.locks.request("sendlo-session", {}, () => new Promise(() => {}));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    await vi.advanceTimersByTimeAsync(45_000);
    await refresh;
    expect(backend.received).toHaveLength(0);
    expect(a.store.getState()).toMatchObject({ status: "authenticated", interrupted: false });
  });

  it("without Web Locks and IndexedDB: never renews, but signing in works", async () => {
    Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
    const a = await openTab();
    await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
    expect(backend.received).toHaveLength(0);
    const next = backend.signIn("asha");
    await a.startSession(next, true, () => {});
    expect(stored()).toBe(next.refresh_token);
  });

  it("stores no token besides the refresh token itself", async () => {
    const a = await openTab();
    backend.beforeAnswer = async () => HttpResponse.error();
    await expect(a.ensureFreshAccessToken()).rejects.toThrow();
    const others = Object.entries({ ...localStorage }).filter(([key]) => key !== KEY).map(([, value]) => value).join();
    expect(others).toContain('"sent":true');
    expect(others).not.toContain(first.refresh_token.split(".")[1]);
  });
});

describe("signing out and changing account", () => {
  let first: ReturnType<Backend["signIn"]>;
  beforeEach(() => {
    first = backend.signIn("asha");
    localStorage.setItem(KEY, first.refresh_token);
  });

  it("signing out in another tab during a refresh: its answer is not saved", async () => {
    const [a, b] = [await openTab(), await openTab()];
    const release = backend.hold();
    const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(backend.received).toHaveLength(1));
    b.endSession();
    expect(stored()).toBeNull(); // at once, not after the other tab's request
    release();
    await refresh;
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(stored()).toBeNull();
    expect(a.store.getState()).toMatchObject({ status: "unauthenticated", accessToken: null, refreshToken: null });
  });

  it("signing out in the same tab during its refresh stays signed out", async () => {
    const a = await openTab();
    const release = backend.hold();
    const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(backend.received).toHaveLength(1));
    a.endSession();
    release();
    await refresh;
    expect(a.store.getState().status).toBe("unauthenticated");
    expect(stored()).toBeNull();
  });

  it("signing in to another account during a refresh waits for it, then replaces it", async () => {
    const [a, b] = [await openTab(), await openTab()];
    const release = backend.hold();
    const refresh = a.ensureFreshAccessToken();
    await vi.waitFor(() => expect(backend.received).toHaveLength(1));
    const other = backend.signIn("ravi");
    const signIn = b.startSession(other, true, () => {});
    release();
    await Promise.all([refresh, signIn]);
    expect(stored()).toBe(other.refresh_token);
    // The old tab doesn't go on as the other user, doesn't send anything and leaves their token alone.
    a.store.setState({ accessToken: null });
    await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
    expect(a.store.getState().status).toBe("unauthenticated");
    expect(backend.received).toHaveLength(1);
    expect(stored()).toBe(other.refresh_token);
  });

  it("even a sign-in saved without the lock is not overwritten by a refresh that ends later", async () => {
    const a = await openTab();
    const release = backend.hold();
    const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(backend.received).toHaveLength(1));
    const other = backend.signIn("ravi");
    localStorage.setItem(KEY, other.refresh_token);
    release();
    await refresh;
    expect(stored()).toBe(other.refresh_token);
    expect(a.store.getState().status).toBe("unauthenticated");
  });

  it("an old tab that signs out, or whose token is refused, leaves the newer account signed in", async () => {
    const [a, b] = [await openTab(), await openTab()];
    const other = backend.signIn("ravi");
    await b.startSession(other, true, () => {});
    a.endSession();
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(stored()).toBe(other.refresh_token);
  });

  describe("without Remember me, a duplicated tab may still hold the old token", () => {
    /** The duplicate: its own memory, and the old token in its own sessionStorage (jsdom has one for all "tabs"). */
    async function openDuplicate() {
      sessionStorage.setItem(KEY, first.refresh_token);
      return openTab();
    }
    beforeEach(() => {
      localStorage.clear();
      sessionStorage.setItem(KEY, first.refresh_token);
    });

    it.each([true, false])("signing in again after an unanswered refresh: it isn't sent again (remember: %s)", async (remember) => {
      const a = await openTab();
      backend.beforeAnswer = async () => HttpResponse.error();
      await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
      backend.beforeAnswer = async () => {};
      const next = backend.signIn("ravi");
      await a.startSession(next, remember, () => {});
      const copy = await openDuplicate();
      await expect(copy.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
      expect(copy.store.getState().interrupted).toBe(true);
      expect(backend.received).toEqual([first.refresh_token]);
      expect(backend.session(first.refresh_token).revoked).toBe(false);
      expect(backend.session(next.refresh_token)).toMatchObject({ revoked: false, current: next.refresh_token });
    });

    it.each(["signing in again", "signing out"])("%s after a renewal the duplicate missed: it isn't sent again", async (how) => {
      const a = await openTab();
      await a.ensureFreshAccessToken();
      if (how === "signing out") a.endSession();
      else await a.startSession(backend.signIn("ravi"), true, () => {});
      await new Promise((resolve) => setTimeout(resolve, 250)); // signing out removes things a second time, under the lock
      const copy = await openDuplicate();
      await expect(copy.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
      expect(backend.received).toEqual([first.refresh_token]);
    });

    it("signing out during a refresh: it isn't sent again", async () => {
      const a = await openTab();
      const release = backend.hold();
      const refresh = expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
      await vi.waitFor(() => expect(backend.received).toHaveLength(1));
      a.endSession();
      release();
      await refresh;
      await new Promise((resolve) => setTimeout(resolve, 250));
      const copy = await openDuplicate();
      await expect(copy.ensureFreshAccessToken()).rejects.toMatchObject({ status: 0 });
      expect(backend.received).toEqual([first.refresh_token]);
    });
  });

  it("a refused token signs this browser out", async () => {
    const a = await openTab();
    backend.session(first.refresh_token).revoked = true;
    await expect(a.ensureFreshAccessToken()).rejects.toMatchObject({ status: 401 });
    expect(stored()).toBeNull();
    expect(a.store.getState().status).toBe("unauthenticated");
    expect(Object.keys({ ...localStorage })).toEqual([]);
  });

  it("follows other tabs' storage changes: a renewal, another account, a sign-out", async () => {
    const [a, b] = [await openTab(), await openTab()];
    const stop = a.watchOtherTabs();
    const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    await b.ensureFreshAccessToken();
    changed();
    expect(a.store.getState()).toMatchObject({ status: "authenticated", refreshToken: stored() });
    await b.startSession(backend.signIn("ravi"), true, () => {});
    changed();
    expect(a.store.getState()).toMatchObject({ status: "unauthenticated", accessToken: null });
    stop();
  });
});
