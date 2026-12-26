import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "../../../test/msw/server";
import { installWebLocks } from "../../../test/web-locks";
import { tokenStorage } from "@/lib/tokenStorage";
import type { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { apiRequest } from "@/services/interceptor";
import { endSession, startSession } from "@/services/session";
import { useAuthStore } from "@/store/authStore";

/** A request belongs to the session it was made in: it is never sent, or answered, as whoever signed in since. */

const BASE = "http://localhost/api/v1";
const NOTE = { note: "written by asha" };
const encode = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.s`;
let count = 0;

function tokensOf(user: string, sid = `sid-${user}-${++count}`) {
  const exp = Math.floor(Date.now() / 1000) + 900;
  return {
    access_token: encode({ sub: user, sid, exp, jti: ++count }), refresh_token: encode({ sid, jti: ++count }),
    token_type: "bearer" as const, expires_in: 900,
  };
}
const signIn = (user: string) => startSession(tokensOf(user), true, () => {});
const fail = (status: number, message = "no") =>
  HttpResponse.json({ success: false, message, data: null, errors: [], metadata: null }, { status });
const ok = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data, errors: [], metadata: null });

/** Every request that reached the backend, by the account whose token it carried. */
let received: { user: string; body: unknown }[];
let refreshes: number;

/** The first request is held until `release()`, then gets `answer`. Any later one succeeds, whoever sends it. */
function serveHeld(answer: () => Response) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  server.use(
    http.all(`${BASE}/thing`, async ({ request }) => {
      const user = JSON.parse(atob(request.headers.get("authorization")!.split(".")[1])).sub;
      received.push({ user, body: request.method === "POST" ? await request.json() : null });
      if (received.length > 1) return ok(`done for ${user}`);
      await held;
      return answer();
    }),
  );
  return release;
}
const post = () => apiRequest(BASE, "/thing", { method: "POST", body: NOTE });
const reached = (n: number) => vi.waitFor(() => expect(received).toHaveLength(n));
/** Longer than any retry would take. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

async function expectSessionChanged(request: Promise<unknown>) {
  const error = (await request.then(() => expect.fail("must not succeed"), (e: unknown) => e)) as ApiError;
  expect(error).toMatchObject({ name: "Error", status: 401, code: "SESSION_CHANGED", requestId: null });
  expect(JSON.stringify([error.message, error.errors])).not.toContain("asha");
  expect(getDisplayMessage(error)).toMatch(/sign-in changed/);
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  installWebLocks();
  received = [];
  refreshes = 0;
  server.use(
    http.post(`${BASE}/auth/refresh`, async ({ request }) => {
      refreshes++;
      const { sid } = JSON.parse(atob(((await request.json()) as { refresh_token: string }).refresh_token.split(".")[1]));
      return ok(tokensOf(sid.split("-")[1], sid));
    }),
  );
  await signIn("asha");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  useAuthStore.getState().clear();
});

describe("the session changes while a request is on its way", () => {
  it.each([
    ["signing out and in as someone else", async () => { endSession(); await signIn("ravi"); }],
    ["signing in as someone else without signing out", () => signIn("ravi")],
    ["the same account signing in again", () => signIn("asha")],
  ])("%s: a late 401 is not retried", async (_, change) => {
    const release = serveHeld(() => fail(401));
    const request = post();
    await reached(1);
    await change();
    const current = useAuthStore.getState();
    release();
    await expectSessionChanged(request);
    await settle();
    expect(received).toEqual([{ user: "asha", body: NOTE }]);
    expect(refreshes).toBe(0);
    expect(useAuthStore.getState()).toBe(current); // the new session isn't touched
  });

  it("the same for a file download", async () => {
    const release = serveHeld(() => fail(401));
    const request = apiRequest(BASE, "/thing", { responseType: "blob" });
    await reached(1);
    await signIn("ravi");
    release();
    await expectSessionChanged(request);
    expect(received).toHaveLength(1);
  });

  it("signing out only: a late 401 is not retried, and nobody is signed in again", async () => {
    const release = serveHeld(() => fail(401));
    const request = post();
    await reached(1);
    endSession();
    release();
    await expectSessionChanged(request);
    await settle();
    expect(received).toHaveLength(1);
    expect(refreshes).toBe(0);
    expect(useAuthStore.getState()).toMatchObject({ status: "unauthenticated", accessToken: null });
    expect(tokenStorage.read()).toBeNull();
  });

  it.each([
    ["success", "json", () => ok("asha's data")],
    ["error", "json", () => fail(409, "asha's data")],
    ["file", "blob", () => new HttpResponse("asha's data")],
    ["file error", "blob", () => fail(409, "asha's data")],
  ] as const)("a late %s isn't handed to the next account", async (_, responseType, answer) => {
    const release = serveHeld(answer);
    const request = apiRequest(BASE, "/thing", { responseType });
    await reached(1);
    await signIn("ravi");
    release();
    await expectSessionChanged(request);
  });

  it("a late success still reaches its caller when nobody else signed in", async () => {
    const release = serveHeld(() => ok("receipt"));
    const request = post();
    await reached(1);
    endSession();
    release();
    await expect(request).resolves.toBe("receipt");
  });

  it("a request still waiting for a new access token is not sent at all", async () => {
    serveHeld(() => ok("x"));
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    server.use(http.post(`${BASE}/auth/refresh`, async () => { refreshes++; await held; return ok(tokensOf("asha")); }));
    useAuthStore.setState({ accessToken: null });
    const request = post().then(() => "sent", () => "refused");
    await vi.waitFor(() => expect(refreshes).toBe(1));
    endSession();
    const next = signIn("ravi");
    answer();
    await next;
    expect(await request).toBe("refused");
    await settle();
    expect(received).toEqual([]);
  });

  it("the session changes during the refresh before the retry", async () => {
    const release = serveHeld(() => fail(401));
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    server.use(http.post(`${BASE}/auth/refresh`, async () => { refreshes++; await held; return ok(tokensOf("asha")); }));
    const request = post().then(() => "sent", () => "refused");
    await reached(1);
    useAuthStore.setState({ accessToken: null }); // expired meanwhile
    release();
    await vi.waitFor(() => expect(refreshes).toBe(1));
    endSession();
    const next = signIn("ravi");
    answer();
    await next;
    expect(await request).toBe("refused");
    await settle();
    expect(received).toEqual([{ user: "asha", body: NOTE }]);
  });

  it("React Query's own retry doesn't send it as the next account either", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 0 } } });
    const release = serveHeld(() => fail(401));
    const query = client.fetchQuery({ queryKey: ["thing"], queryFn: () => apiRequest(BASE, "/thing"), retry: 1 });
    void query.catch(() => {});
    await reached(1);
    await startSession(tokensOf("ravi"), true, () => client.removeQueries()); // as useStoreSession does
    release();
    await settle();
    expect(received).toHaveLength(1);
    expect(client.getQueryData(["thing"])).toBeUndefined();
  });

  it("logs nothing", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    const release = serveHeld(() => fail(401));
    const request = post();
    await reached(1);
    await signIn("ravi");
    release();
    await expectSessionChanged(request);
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });
});

describe("the session stays the same", () => {
  it("a 401 with an expired access token: refreshed once, sent again as the same account", async () => {
    const release = serveHeld(() => fail(401));
    const before = useAuthStore.getState();
    const request = post();
    await reached(1);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 16 * 60_000 });
    release();
    await expect(request).resolves.toBe("done for asha");
    expect(refreshes).toBe(1);
    expect(received).toEqual([{ user: "asha", body: NOTE }, { user: "asha", body: NOTE }]);
    expect(useAuthStore.getState().refreshToken).not.toBe(before.refreshToken); // renewed, still the same session
    expect(useAuthStore.getState().sessionNumber).toBe(before.sessionNumber);
  });

  it("a renewal for another request in between doesn't stop the retry", async () => {
    const release = serveHeld(() => fail(401));
    const request = post();
    await reached(1);
    useAuthStore.setState({ accessToken: null });
    await apiRequest(BASE, "/thing");
    release();
    await expect(request).resolves.toBe("done for asha");
    expect(received.map((r) => r.user)).toEqual(["asha", "asha", "asha"]);
  });

  it("a second 401 is final", async () => {
    server.use(http.post(`${BASE}/thing`, () => { received.push({ user: "asha", body: null }); return fail(401, "still no"); }));
    await expect(post()).rejects.toMatchObject({ status: 401, message: "still no" });
    expect(received).toHaveLength(2);
  });
});
