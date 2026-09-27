/**
 * Interprets a golden-fixture JSON file (`e2e/fixtures/gmb-backend-*.json`) against `GmbBackendModel` — no
 * Playwright, no browser. Small, deliberately dumb DSL (see a fixture file's own `_dsl` block for what each key
 * means); this file is ONLY the interpreter, never a second copy of backend behaviour, and is deliberately NOT
 * bound to one fixture file — `loadFixtureFile` accepts any of them, so a backend contract change that needs its
 * own newly-pinned fixture set (see `syncFixtures.test.ts`) reuses this exact interpreter rather than forking it.
 */
import { expect } from "vitest";
import { GmbBackendModel, type ModelRequest } from "../../../e2e/gmbBackendModel";
import cb7f729FixturesFile from "../../../e2e/fixtures/gmb-backend-cb7f729.json";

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
  seed?: {
    /** `id`/`gmb_location_id` are required; any other `MockPost` field (e.g. `workflow_status`, `approved_at`,
     * `edited_body`, `publish_error`) may be set directly — passed straight to `model.seedPost`. */
    posts?: Array<{ id: string; gmb_location_id: string } & Record<string, Json>>;
    reviews?: Array<{ location: string; count: number; over?: Json }>;
    /** GMB-I3-PHASE-4: seeds (or replaces) a review's current reply attempt directly via `model.seedReply` — the
     * only way to arrange a reply into `APPROVED`/`PUBLISHED`/`PUBLISH_FAILED`/`CONFLICT` for an approve-rejection
     * fixture, since there is no HTTP path from a fresh fixture-model straight to those states. `review_id` must
     * already exist (seed it via `reviews` first, in the SAME fixture, before this key). */
    replies?: Array<{ review_id: string } & Record<string, Json>>;
    /** GMB-10H-1: seeds a one-time schedule directly (e.g. a PUBLISHING/MISSED/CANCELLED one, none of
     * which are reachable via the fixture's own `before` HTTP steps). `post_id` must already exist. */
    schedules?: Array<{ post_id: string } & Record<string, Json>>;
    /** GMB-10H-1: seeds a recurring series directly. `id`/`gmb_location_id` required. */
    series?: Array<{ id: string; gmb_location_id: string } & Record<string, Json>>;
    /** GMB-10H-1: seeds one occurrence of an already-seeded series. `id`/`series_id` required. */
    occurrences?: Array<{ id: string; series_id: string } & Record<string, Json>>;
  };
  /** Merged directly onto the default `loc-1`/`acc-1` BEFORE `before`/`request` run — for a fixture that needs an
   * INELIGIBLE location (disabled, a disconnected account, no Google resource) rather than seeded resources. */
  arrange?: { location?: Record<string, unknown>; account?: Record<string, unknown> };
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
  /** Asserted against `loc-1` AFTER the request — for a side effect the response envelope itself doesn't show
   * (e.g. `data: null` looks the same whether or not `review_sync_status` actually changed underneath it). */
  expectLocationAfter?: Record<string, Json>;
  /** GMB-I3-PHASE-4: asserted (as a SUBSET, regardless of the fixture's own top-level `match`) against
   * `model.posts.find(p => p.id === id)` AFTER the request — proves a rejected approve left the post's own state
   * completely untouched, not merely that the response envelope looked right. */
  expectPostAfter?: { id: string; state: Record<string, Json> };
  /** GMB-I3-PHASE-4: same as `expectPostAfter`, for `model.replies[reviewId]`. */
  expectReplyAfter?: { reviewId: string; state: Record<string, Json> };
  /** GMB-10H-1: same as `expectPostAfter`, for a post's latest schedule (`model.latestScheduleForPost`). */
  expectScheduleAfter?: { postId: string; state: Record<string, Json> };
  /** GMB-10H-1: same as `expectPostAfter`, for `model.series.find(s => s.id === id)`. */
  expectSeriesAfter?: { id: string; state: Record<string, Json> };
}

export interface FixtureFile {
  fixtures: Fixture[];
  source: string;
  provenance: string;
}

/** Reads the standard `{_source, _provenance, fixtures}` shape any golden-fixture JSON file uses. */
export function loadFixtureFile(json: unknown): FixtureFile {
  const file = json as { _source: string; _provenance: string; fixtures: Fixture[] };
  return { fixtures: file.fixtures, source: file._source, provenance: file._provenance };
}

const cb7f729 = loadFixtureFile(cb7f729FixturesFile);
export const fixtures = cb7f729.fixtures;
export const FIXTURE_SOURCE = cb7f729.source;
export const FIXTURE_PROVENANCE = cb7f729.provenance;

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
  if (f.arrange?.account) Object.assign(model.accounts[0], f.arrange.account);
  if (f.arrange?.location) Object.assign(model.locations[0], f.arrange.location);

  for (const post of f.seed?.posts ?? []) {
    const expanded = expand(post) as { id: string; gmb_location_id: string } & Record<string, unknown>;
    model.seedPost({ ...expanded, workflow_status: (expanded.workflow_status as string | undefined) ?? "GENERATED" });
  }
  for (const r of f.seed?.reviews ?? []) model.seedReviews(r.location, r.count, (expand(r.over ?? {}) as Record<string, unknown>) ?? {});
  for (const r of f.seed?.replies ?? []) {
    const { review_id, ...over } = r;
    model.seedReply(review_id, expand(over) as Record<string, unknown>);
  }
  for (const s of f.seed?.schedules ?? []) model.seedSchedule(expand(s) as never);
  for (const s of f.seed?.series ?? []) model.seedSeries(expand(s) as never);
  for (const o of f.seed?.occurrences ?? []) model.seedOccurrence(expand(o) as never);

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
  if (f.expectLocationAfter) {
    const loc = model.locations.find((l) => l.id === "loc-1");
    const diffs = compare(expand(f.expectLocationAfter), loc, true, "$.loc-1");
    expect(diffs, `${f.id}: location state mismatch\n${diffs.join("\n")}`).toEqual([]);
  }
  if (f.expectPostAfter) {
    const post = model.posts.find((p) => p.id === f.expectPostAfter!.id);
    const diffs = compare(expand(f.expectPostAfter.state), post, true, `$.post-${f.expectPostAfter.id}`);
    expect(diffs, `${f.id}: post state mismatch\n${diffs.join("\n")}`).toEqual([]);
  }
  if (f.expectReplyAfter) {
    const reply = model.replies[f.expectReplyAfter.reviewId];
    const diffs = compare(expand(f.expectReplyAfter.state), reply, true, `$.reply-${f.expectReplyAfter.reviewId}`);
    expect(diffs, `${f.id}: reply state mismatch\n${diffs.join("\n")}`).toEqual([]);
  }
  if (f.expectScheduleAfter) {
    // The RAW row, not `latestScheduleForPost` (which deliberately excludes CANCELLED — see its own
    // docstring) — a fixture asserting "the schedule ended up CANCELLED" needs the row itself, not the
    // "what a fresh GET would embed" view.
    const schedule = [...model.schedules].reverse().find((s) => s.post_id === f.expectScheduleAfter!.postId);
    const diffs = compare(expand(f.expectScheduleAfter.state), schedule, true, `$.schedule-${f.expectScheduleAfter.postId}`);
    expect(diffs, `${f.id}: schedule state mismatch\n${diffs.join("\n")}`).toEqual([]);
  }
  if (f.expectSeriesAfter) {
    const series = model.series.find((s) => s.id === f.expectSeriesAfter!.id);
    const diffs = compare(expand(f.expectSeriesAfter.state), series, true, `$.series-${f.expectSeriesAfter.id}`);
    expect(diffs, `${f.id}: series state mismatch\n${diffs.join("\n")}`).toEqual([]);
  }
}
