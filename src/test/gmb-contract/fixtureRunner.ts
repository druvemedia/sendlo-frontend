/**
 * Interprets `e2e/fixtures/gmb-backend-cb7f729.json` against `GmbBackendModel` — no Playwright, no browser.
 * Small, deliberately dumb DSL (see the fixture file's own `_dsl` block for what each key means); this file is
 * ONLY the interpreter, never a second copy of backend behaviour.
 */
import { expect } from "vitest";
import { GmbBackendModel, type ModelRequest } from "../../../e2e/gmbBackendModel";
import fixturesFile from "../../../e2e/fixtures/gmb-backend-cb7f729.json";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

interface FixtureRequest {
  method: string;
  path: string;
  body?: Json;
  expectStatus?: number;
}
export interface Fixture {
  id: string;
  kind: string;
  derivedFrom: string[];
  seed?: { posts?: Array<{ id: string; gmb_location_id: string; workflow_status?: string }>; reviews?: Array<{ location: string; count: number; over?: Json }> };
  before?: FixtureRequest[];
  queue?: { reply?: Record<string, string[]>; post?: Record<string, string[]> };
  inject?: { method: string; path: string; status: number };
  noAuth?: boolean;
  match?: "exact" | "subset";
  request: FixtureRequest;
  status: number;
  response: Json;
  recordsViolation?: string;
  noRetryAfterHeader?: boolean;
}

export const fixtures = (fixturesFile as { fixtures: Fixture[] }).fixtures;
export const FIXTURE_SOURCE = (fixturesFile as { _source: string })._source;
export const FIXTURE_PROVENANCE = (fixturesFile as { _provenance: string })._provenance;

/** Expands `{ "$repeat": ["x", 3] }` → `"xxx"`, recursively, everywhere in a fixture value. */
function expand(value: Json): unknown {
  if (Array.isArray(value)) return value.map(expand);
  if (value && typeof value === "object") {
    if ("$repeat" in value && Array.isArray((value as { $repeat: unknown }).$repeat)) {
      const [text, n] = (value as { $repeat: [string, number] }).$repeat;
      return text.repeat(n);
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expand(v)]));
  }
  return value;
}

/** Runs one fixture's `seed`/`before`/`inject` steps, then its own `request`, and returns the model + response. */
export function runFixture(f: Fixture): { model: GmbBackendModel; response: ReturnType<GmbBackendModel["respond"]> } {
  const model = new GmbBackendModel({ noAccounts: true });
  model.accounts.push({ id: "acc-1", google_user_id: "google-sub-1", email: "owner@acme.example", connected: true, token_expires_at: "2099-01-01T00:00:00+00:00", created_at: "2026-09-01T00:00:00+00:00" });
  model.addLocation({ id: "loc-1", enabled: true });

  for (const post of f.seed?.posts ?? []) model.seedPost({ ...post, workflow_status: post.workflow_status ?? "GENERATED" });
  for (const r of f.seed?.reviews ?? []) model.seedReviews(r.location, r.count, (expand(r.over ?? {}) as Record<string, unknown>) ?? {});

  const auth = f.noAuth ? undefined : "Bearer test-token";
  const send = (r: FixtureRequest) => model.respond({ method: r.method, path: r.path, rawBody: r.body !== undefined ? JSON.stringify(expand(r.body)) : "", authorization: auth } satisfies ModelRequest);

  // Queued outcomes and injected failures are set up BEFORE the 'before' steps run: a fixture's `before` array can
  // itself include the request that is meant to consume the queued outcome (e.g. the first publish that hits a
  // queued "conflict").
  if (f.queue?.reply) for (const [id, outcomes] of Object.entries(f.queue.reply)) model.queueReplyOutcome(id, ...(outcomes as never[]));
  if (f.queue?.post) for (const [id, outcomes] of Object.entries(f.queue.post)) model.queuePostOutcome(id, ...(outcomes as never[]));
  if (f.inject) model.failNext(f.inject.method, new RegExp(`^${f.inject.path}$`), f.inject.status);

  for (const step of f.before ?? []) {
    const res = send(step);
    if (step.expectStatus !== undefined && res.status !== step.expectStatus) {
      throw new Error(`fixture ${f.id}: 'before' step ${step.method} ${step.path} returned ${res.status}, expected ${step.expectStatus}`);
    }
  }

  return { model, response: send(f.request) };
}

/** A `<placeholder>` in a fixture value matches ANY value of the plausible kind; everything else must match exactly. */
function placeholderOk(placeholder: string, actual: unknown): boolean {
  switch (placeholder) {
    case "<datetime>":
    case "<request-id>":
    case "<any-string>":
      return typeof actual === "string" && actual.length > 0;
    default:
      return false;
  }
}

/** `match: "exact"` (default) walks the whole tree; `match: "subset"` only checks the keys the fixture lists. */
function compare(expected: unknown, actual: unknown, subset: boolean, path: string): string[] {
  if (typeof expected === "string" && expected.startsWith("<") && expected.endsWith(">")) {
    return placeholderOk(expected, actual) ? [] : [`${path}: expected a ${expected}, got ${JSON.stringify(actual)}`];
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return [`${path}: expected an array, got ${JSON.stringify(actual)}`];
    if (expected.length !== actual.length) return [`${path}: expected ${expected.length} items, got ${actual.length}`];
    return expected.flatMap((e, i) => compare(e, actual[i], subset, `${path}[${i}]`));
  }
  if (expected && typeof expected === "object") {
    if (!actual || typeof actual !== "object") return [`${path}: expected an object, got ${JSON.stringify(actual)}`];
    const keys = subset ? Object.keys(expected) : new Set([...Object.keys(expected), ...Object.keys(actual as object)]);
    return [...keys].flatMap((k) => compare((expected as Record<string, unknown>)[k], (actual as Record<string, unknown>)[k], subset, `${path}.${k}`));
  }
  return Object.is(expected, actual) ? [] : [`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
}

/** Asserts a fixture's expected envelope against the model's real response, and its status/violation expectations. */
export function assertFixture(f: Fixture, model: GmbBackendModel, response: ReturnType<GmbBackendModel["respond"]>) {
  expect(response.status, `${f.id}: HTTP status`).toBe(f.status);
  const diffs = compare(expand(f.response), response.body, f.match === "subset", "$");
  expect(diffs, `${f.id}: response mismatch\n${diffs.join("\n")}`).toEqual([]);
  if (f.recordsViolation) {
    expect(model.violations.some((v) => v.kind === f.recordsViolation), `${f.id}: expected a "${f.recordsViolation}" violation`).toBe(true);
  }
}
