/**
 * Wires `GmbBackendModel` into MSW so the REAL `src/api/gmb.ts` functions (going through the real
 * `src/services/interceptor.ts`) can be driven against the model, exactly as `gmbOwnerMock.ts` wires it into
 * Playwright. This is what proves "every route `src/api/gmb.ts` calls has a mock handler" as an actual HTTP round
 * trip, not a name comparison — a typo'd path or verb in either the model or `gmb.ts` shows up as a real 404.
 */
import { http, HttpResponse, type HttpHandler } from "msw";
import { GmbBackendModel, type ModelRequest } from "../../../e2e/gmbBackendModel";
import { GMB_BASE } from "../gmb-test-utils";

/** One MSW handler per HTTP verb, all delegating to the same model instance. */
export function modelHandlers(model: GmbBackendModel): HttpHandler[] {
  const respond = async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const req: ModelRequest = {
      method: request.method,
      path: url.pathname.replace(/^\/api\/v1/, ""),
      search: url.search,
      rawBody: request.method === "GET" || request.method === "HEAD" ? "" : await request.text(),
      authorization: request.headers.get("authorization") ?? undefined,
      // `origin` is deliberately OMITTED: `EXPECTED_GMB_ORIGIN`'s check is an E2E/Playwright concern (STEP 10 — a
      // built app must only ever address the non-routable CI host). Unit tests legitimately use a different fake
      // origin (`GMB_BASE`, vitest.config.ts's `TEST_ENV`) and never reach a real network in any case.
    };
    const res = model.respond(req);
    return HttpResponse.json(res.body, { status: res.status, headers: res.headers });
  };
  return (["get", "post", "put", "delete", "patch"] as const).map((verb) => http[verb](`${GMB_BASE}/gmb/*`, respond));
}
