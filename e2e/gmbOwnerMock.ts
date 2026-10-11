import type { Page, Route } from "@playwright/test";
import { GmbBackendModel, notFound } from "./gmbBackendModel";

export * from "./gmbBackendModel";

/**
 * PLAYWRIGHT ADAPTER for the GMB owner E2E suite. TEST INFRASTRUCTURE ONLY — registered through `page.route`,
 * never shipped, never talking to Google or to any real GMB host.
 *
 *   real backend (cb7f729)  →  GmbBackendModel  →  THIS adapter  →  E2E frontend
 *
 * ALL backend semantics live in `gmbBackendModel.ts` (which vitest tests without a browser). This file only:
 *   - fakes the owner session (auth / notifications / usage) so `/gmb` renders,
 *   - turns a Playwright `Route` into a `ModelRequest` and the `ModelResponse` back into a fulfilled route,
 *   - guarantees nothing ever leaves the test host: every `/api/v1/**` request is answered here, and a request to a
 *     known REAL host (production API, Google) outside `/api/v1` is aborted and recorded as an escape.
 *
 * It never shapes a response to make a frontend pass. A frontend that breaks the contract is RECORDED in
 * `violations` (inherited from the model) and the test fails through `assertNoViolations()`.
 */

const FAR_FUTURE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.sig";

/** Hosts that must never receive a request from an E2E run. */
const REAL_HOSTS = new Set(["api.sendlo.app", "api.predo.in", "gmb-api.ci.invalid", "accounts.google.com", "oauth2.googleapis.com"]);
const isRealHost = (host: string) => REAL_HOSTS.has(host) || host.endsWith(".googleapis.com");

/** App-shell envelope (auth / notifications / usage). Not part of gmb-service. */
function shellOk(data: unknown) {
  return JSON.stringify({ success: true, message: "Success", data, errors: [], metadata: null });
}

export class GmbOwnerMock extends GmbBackendModel {
  /** Requests that tried to reach a real host and were aborted. */
  escapes: string[] = [];

  async install(page: Page) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("sendlo_refresh_token", "e2e-refresh");
        localStorage.setItem("sendlo_remember", "1");
      } catch {
        /* ignore */
      }
    });

    // Registered FIRST so the `/api/v1/**` route below (registered later, matched first) still wins for API calls.
    await page.route(
      (url) => isRealHost(url.hostname) && !url.pathname.startsWith("/api/v1/"),
      async (route) => {
        const target = route.request().url();
        this.escapes.push(target);
        this.recordViolation({ kind: "request_escaped_the_mock", method: route.request().method(), path: target, detail: "a request to a real host outside /api/v1 was aborted" });
        await route.abort("blockedbyclient");
      },
    );
    await page.route("**/api/v1/**", (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    const json = (status: number, payload: string, headers?: Record<string, string>) => route.fulfill({ status, contentType: "application/json", body: payload, headers });

    // ---- app shell (auth / notifications / usage) ----
    if (p === "/auth/refresh" && m === "POST") return json(200, shellOk({ access_token: FAR_FUTURE_JWT, refresh_token: "e2e-refresh" }));
    if (p === "/auth/me") return json(200, shellOk({ id: "u-1", name: "Owner One", email: "owner@example.com", email_verified: true, phone_verified: true }));
    if (p.startsWith("/notifications")) return json(200, shellOk(p === "/notifications/unread-count" ? { count: 0 } : []));
    if (p === "/usage/summary") return json(200, shellOk({ plan: null, limits: {}, usage: {} }));

    if (!p.startsWith("/gmb/")) {
      // Something else in /api/v1 that this suite does not model. It is answered (never forwarded) AND recorded.
      this.recordViolation({ kind: "request_escaped_the_mock", method: m, path: p, detail: "an unmocked non-GMB /api/v1 request" });
      return json(404, JSON.stringify(notFound(`unmocked ${m} ${p}`).body));
    }

    // GMB-AUDIT-4: the report is binary. Route it through the model (ownership/lifecycle), then serve bytes.
    if (m === "GET" && /^\/gmb\/audits\/[^/]+\/report\.pdf$/.test(p)) {
      const r = this.respond({ method: m, path: p, search: url.search, rawBody: "", authorization: req.headers()["authorization"], origin: url.origin });
      if (r.status === 200) {
        return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n% e2e mock report\n%%EOF\n"),
          headers: { "Content-Disposition": 'attachment; filename="sendlo-gmb-audit-2026-10-10.pdf"', "Cache-Control": "no-store" } });
      }
      return json(r.status, JSON.stringify(r.body), r.headers);
    }

    const res = this.respond({
      method: m,
      path: p,
      search: url.search,
      rawBody: req.postData() ?? "",
      authorization: req.headers()["authorization"],
      origin: url.origin,
    });
    return json(res.status, res.body ? JSON.stringify(res.body) : "", res.headers);
  }
}

