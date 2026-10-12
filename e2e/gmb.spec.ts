import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { AUDIT, AUDIT32, AUDIT32_FINDINGS, AUDIT_FINDINGS } from "./fixtures/auditFixture";
import { GmbOwnerMock, type GmbMockOptions } from "./gmbOwnerMock";
import { CONSENT_TEXT_VERSION } from "./gmbBackendModel";

/**
 * GMB owner E2E. Every test runs against the deterministic in-memory `GmbOwnerMock` (page.route) — there is
 * no real Google, no real backend, and no network beyond the built Next app itself.
 */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
// Same allow-list the reviews suite uses: the #0092FE primary fails AA for small text (pre-existing design-
// token debt). Everything else must be clean, so a NEW accessibility regression still fails the gate.
const PRE_EXISTING_RULE_IDS = new Set(["color-contrast"]);

async function axeClean(page: Page, context: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const unexpected = results.violations.filter((v) => !PRE_EXISTING_RULE_IDS.has(v.id));
  expect(unexpected, `${context}: ${unexpected.map((v) => `${v.id} (${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")})`).join(", ")}`).toEqual([]);
}

interface Session {
  mock: GmbOwnerMock;
  errors: string[];
}

/** Installs the mock, records uncaught page errors, and flags any browser request to the backend's oauth callback. */
async function start(page: Page, opts: GmbMockOptions = {}): Promise<Session> {
  const mock = new GmbOwnerMock(opts);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    if (/\/api\/v1\/gmb\/oauth\/callback/.test(r.url())) errors.push(`frontend requested the oauth callback: ${r.url()}`);
  });
  await mock.install(page);
  return { mock, errors };
}

const WS = "/gmb?account=acc-1";
const LOC = (loc: string, section = "locations") => `/gmb?account=acc-1&section=${section}&location=${loc}`;
const REVIEW = (loc: string, review: string) => `${LOC(loc, "reviews")}&review=${review}`;
const POST = (loc: string, post: string) => `${LOC(loc, "posts")}&post=${post}`;

const btn = (page: Page, name: string | RegExp, exact = false) => page.getByRole("button", { name, exact });
/** The header's location switcher trigger (only present when the account has two or more locations). */
const switcher = (page: Page) => page.getByRole("button", { name: /^switch location\. current location/i });
/** Alerts that actually say something — Next's own (empty) route announcer is also `role="alert"`. */
const alerts = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

/** Real, comfortably-future date relative to the machine's actual clock (GMB-10H-5: the schedule/series
 * dialogs' own advisory "is this too soon / too far" hints are based on `new Date()`, not the mock's
 * fixed `NOW`) — shared by the one-time-scheduling and recurring-series describe blocks below. */
const futureDate = (daysAhead: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
};

/** Opens a `GmbTimezoneSelect` trigger, searches, and picks a zone — shared by every dialog that embeds
 * one (the one-time schedule dialog and the recurring-series form). */
async function pickTimezone(page: Page, triggerName: RegExp, zoneSearch: string, zoneName: RegExp) {
  await page.getByRole("button", { name: triggerName }).click();
  const search = page.getByRole("combobox", { name: /search timezones/i });
  await search.fill(zoneSearch);
  await page.getByRole("option", { name: zoneName }).click();
}

/* ==================================================================== A. route guard */

test.describe("GMB routes — protected", () => {
  for (const path of ["/gmb", "/gmb?account=acc-1&section=reviews", "/gmb/accounts/acc-1/locations/loc-1", "/gmb/accounts/acc-1/locations/loc-1/reviews/rev-1", "/gmb/accounts/acc-1/locations/loc-1/posts/post-1"]) {
    test(`unauthenticated ${path} follows the existing auth behaviour → /login`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await page.waitForURL(/\/login/);
    });
  }

  test("the OAuth callback landing page is public (no login redirect)", async ({ page }) => {
    await page.goto("/gmb/callback?gmb=failed&reason=denied");
    await expect(page.getByRole("heading", { name: /connection failed/i })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/gmb/callback");
  });
});

/* ========================================================================= B. OAuth */

test.describe("OAuth connect + callback", () => {
  test.slow();

  test("empty state → Connect Google → mocked authorization URL → callback success → dashboard; the backend callback is never fetched", async ({ page }) => {
    const { mock, errors } = await start(page, { noAccounts: true });
    await page.goto("/gmb");
    await expect(page.getByText("Connect your Google Business Profile")).toBeVisible();

    await btn(page, /connect google/i).click();
    await page.waitForURL(/\/gmb\/callback\?gmb=connected/);
    await expect(page.getByRole("heading", { name: /google account connected/i })).toBeVisible();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    expect(mock.count(/^POST \/gmb\/oauth\/connect$/)).toBe(1);
    expect(JSON.parse(mock.requests(/oauth\/connect/)[0].raw)).toEqual({ platform: "web" });
    expect(mock.callbackHits).toBe(0);
    expect(errors).toEqual([]);
  });

  test("a connected account then appears in the workspace", async ({ page }) => {
    const { mock } = await start(page, { noAccounts: true });
    await page.goto("/gmb");
    await btn(page, /connect google/i).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
    await page.goto("/gmb");
    await expect(page.getByText("second@acme.example").first()).toBeVisible();
    expect(mock.callbackHits).toBe(0);
  });

  const REASONS: Array<[string, RegExp]> = [
    ["denied", /cancelled the google connection/i],
    ["oauth_error", /unexpected error/i],
    ["invalid_state", /expired or was already used/i],
    ["gmb_already_connected", /already connected to another sendlo account/i],
    ["token_exchange_failed", /couldn.t be reached to finish connecting/i],
  ];
  for (const [reason, copy] of REASONS) {
    test(`callback failure: ${reason}`, async ({ page }) => {
      const { mock } = await start(page);
      await page.goto(`/gmb/callback?gmb=failed&reason=${reason}`);
      await expect(page.getByRole("heading", { name: /connection failed/i })).toBeVisible();
      await expect(page.getByText(copy)).toBeVisible();
      expect(mock.log).toEqual([]); // the page interprets the URL itself — no GMB request at all
    });
  }

  test("an unknown reason gets safe fallback copy and is never echoed", async ({ page }) => {
    await start(page);
    await page.goto("/gmb/callback?gmb=failed&reason=%3Cimg%20src%3Dx%3E&code=SECRET&access_token=SECRET");
    await expect(page.getByText(/we couldn.t complete the connection/i)).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain("SECRET");
    expect(html).not.toContain("<img src=x>");
  });

  test("Try again restarts the flow through POST /gmb/oauth/connect (and lands on the mocked failure again)", async ({ page }) => {
    const { mock } = await start(page);
    mock.connectOutcome = { gmb: "failed", reason: "denied" };
    await page.goto("/gmb/callback?gmb=failed&reason=invalid_state");
    await btn(page, /try connecting again/i).click();
    await page.waitForURL(/reason=denied/);
    await expect(page.getByText(/cancelled the google connection/i)).toBeVisible();
    expect(mock.count(/^POST \/gmb\/oauth\/connect$/)).toBe(1);
    expect(mock.callbackHits).toBe(0);
  });
});

/* ====================================================================== C. locations */

test.describe("locations", () => {
  test.slow();

  test("account + discovered locations, tri-state verification, unknown business status, expired location", async ({ page }) => {
    const { mock, errors } = await start(page);
    await page.goto(WS);
    await expect(page.getByText("owner@acme.example").first()).toBeVisible();
    await expect(page.getByText("Connected", { exact: true }).first()).toBeVisible();

    const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
    await expect(row("Acme Coffee").getByText("Verified", { exact: true })).toBeVisible();
    // is_verified null and false both read "Not verified" — null is never shown as verified or pending
    await expect(row("Acme Bakery").getByText("Not verified")).toBeVisible();
    await expect(row("Acme Bakery").getByText("Verified", { exact: true })).toHaveCount(0);
    await expect(row("Acme Roasters").getByText("Not verified")).toBeVisible();
    // an open Google enum value the app has never seen is shown as-is
    await expect(row("Acme Bakery")).toContainText("TEMPORARILY_RELOCATED");
    // an EXPIRED location is not a blank card
    await expect(row("Location profile expired")).toContainText(/profile data needs refreshing/i);
    await expect(row("Location profile expired").getByText("Enabled", { exact: true })).toBeVisible();

    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1);
    expect(errors).toEqual([]);
  });

  test("discovery runs once and thereafter ONLY on an explicit Refresh — never on focus, remount or a timer", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(WS);
    await expect(page.getByText("Acme Coffee").first()).toBeVisible();
    const discovery = () => mock.count(/GET \/gmb\/accounts\/acc-1\/locations/);
    expect(discovery()).toBe(1);

    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await btn(page, "Connection", true).click();
    await btn(page, "Locations", true).click();
    await page.waitForTimeout(2500);
    expect(discovery()).toBe(1);

    await btn(page, /refresh locations/i).click();
    await expect.poll(discovery).toBe(2);
    await page.waitForTimeout(1500);
    expect(discovery()).toBe(2);
  });

  test("enable and disable go through the API and never re-run discovery", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(WS);
    await btn(page, "Enable Acme Coffee").click();
    await expect(btn(page, "Disable Acme Coffee")).toBeVisible();
    expect(mock.locations.find((l) => l.id === "loc-1")?.enabled).toBe(true);

    await btn(page, "Disable Acme Coffee").click();
    await expect(btn(page, "Enable Acme Coffee")).toBeVisible();
    expect(mock.locations.find((l) => l.id === "loc-1")?.enabled).toBe(false);

    expect(mock.count(/POST \/gmb\/locations\/loc-1\/(enable|disable)/)).toBe(2);
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1);
  });

  test("a rate-limited discovery shows friendly copy, is not retried, and works after a manual Try again", async ({ page }) => {
    const { mock } = await start(page);
    mock.failNext("GET", /\/gmb\/accounts\/acc-1\/locations$/, 429, { message: "Too many requests. Limit is 10 per 60s." });
    await page.goto(WS);
    const alert = page.getByRole("alert").filter({ hasText: /wait a moment/i });
    await expect(alert).toBeVisible();
    await page.waitForTimeout(2000);
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1);
    await alert.getByRole("button", { name: /try again/i }).click();
    await expect(page.getByText("Acme Coffee").first()).toBeVisible();
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(2);
  });

  test("expired location detail: refresh notice, every Google field 'Not available', enabled state kept, Sendlo settings still there", async ({ page }) => {
    await start(page);
    await page.goto(LOC("loc-4"));
    await expect(page.getByText("Profile data needs refreshing").first()).toBeVisible();
    const google = page.getByRole("region", { name: /google profile/i });
    await expect(google.getByText("Not available").first()).toBeVisible();
    await expect(google.getByText("Not verified")).toBeVisible();
    await expect(page.getByRole("region", { name: /in sendlo/i })).toContainText("Expired");
    await expect(btn(page, "Disable Location profile expired")).toBeVisible(); // enabled stays true
    await expect(page.getByRole("region", { name: /business context/i })).toBeVisible();
    await expect(alerts(page)).toHaveCount(0); // never a generic server error
  });

  test("a ?location= that isn't on the account is never opened: the list is shown, the param is dropped, and the user is told", async ({ page }) => {
    const { errors } = await start(page);
    await page.goto(LOC("loc-gone"));
    await expect(page.getByText(/isn't on this google account/i)).toBeVisible();
    await expect(page.getByRole("region", { name: /google profile/i })).toHaveCount(0);
    await expect(page.getByRole("listitem").filter({ hasText: "Acme Coffee" })).toBeVisible();
    await expect(page).not.toHaveURL(/loc-gone/);
    expect(errors).toEqual([]);
  });
});

/* =============================================================== D. business settings */

test.describe("business context + automation", () => {
  test.slow();

  test("context: empty load → save → reload shows it; later edits send ONLY changed fields; clearing sends explicit null", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const ctx = page.getByRole("region", { name: /business context/i });
    await expect(ctx.getByText(/nothing saved for this location yet/i)).toBeVisible();
    await expect(ctx.getByLabel(/^language/i)).toHaveValue("");

    await ctx.getByLabel(/^business name/i).fill("Acme Coffee Co");
    await ctx.getByLabel(/^brand tone/i).fill("warm, concise");
    await ctx.getByLabel(/^forbidden topics/i).fill("politics\npricing");
    await ctx.getByRole("button", { name: /save business context/i }).click();
    await expect(ctx.getByText(/business context saved/i)).toBeVisible();
    const first = JSON.parse(mock.requests(/PUT \/gmb\/locations\/loc-1\/context/)[0].raw);
    expect(first).toEqual({ business_name: "Acme Coffee Co", brand_tone: "warm, concise", forbidden_topics: ["politics", "pricing"] });

    await page.reload();
    await expect(page.getByRole("region", { name: /business context/i }).getByLabel(/^business name/i)).toHaveValue("Acme Coffee Co");
    await expect(page.getByRole("region", { name: /business context/i }).getByLabel(/^language/i)).toHaveValue("en"); // server default is authoritative

    const ctx2 = page.getByRole("region", { name: /business context/i });
    await ctx2.getByLabel(/^category/i).fill("Coffee shop");
    await ctx2.getByLabel(/^brand tone/i).fill("");
    await ctx2.getByRole("button", { name: /save business context/i }).click();
    await expect(ctx2.getByText(/business context saved/i)).toBeVisible();
    const second = JSON.parse(mock.requests(/PUT \/gmb\/locations\/loc-1\/context/)[1].raw);
    expect(second).toEqual({ category: "Coffee shop", brand_tone: null }); // changed only; the clear is an explicit null
  });

  test("context: a save with nothing changed cannot be sent", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const ctx = page.getByRole("region", { name: /business context/i });
    await expect(ctx.getByRole("button", { name: /save business context/i })).toBeDisabled();
    expect(mock.count(/PUT \/gmb\/locations\/loc-1\/context/)).toBe(0);
  });

  test("automation: defaults load, an edit sends the COMPLETE object, and saving the defaults asks for confirmation first", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const auto = page.getByRole("region", { name: /review reply automation/i });
    await expect(auto.getByLabel(/^minimum rating/i)).toHaveValue("3");
    await expect(auto.getByLabel(/^maximum rating/i)).toHaveValue("5");
    await expect(auto.getByRole("checkbox", { name: /automation enabled/i })).toBeChecked();

    await auto.getByLabel(/^minimum rating/i).fill("2");
    await auto.getByRole("checkbox", { name: /automation enabled/i }).click();
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    await expect(auto.getByText(/automation settings saved/i)).toBeVisible();
    expect(JSON.parse(mock.requests(/PUT \/gmb\/locations\/loc-1\/automation/)[0].raw)).toEqual({
      status: "AUTOMATION_DISABLED",
      auto_reply_min_rating: 2,
      auto_reply_max_rating: 5,
    });

    // back to exactly the defaults → confirmation, Cancel sends nothing
    await auto.getByRole("checkbox", { name: /automation enabled/i }).click();
    await auto.getByLabel(/^minimum rating/i).fill("3");
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(/reset to default settings/i);
    await dialog.getByRole("button", { name: /cancel/i }).click();
    await expect(dialog).toHaveCount(0);
    expect(mock.count(/PUT \/gmb\/locations\/loc-1\/automation/)).toBe(1);

    // Confirm sends the complete default object
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: /reset to defaults/i }).click();
    await expect(auto.getByText(/automation settings saved/i)).toBeVisible();
    expect(JSON.parse(mock.requests(/PUT \/gmb\/locations\/loc-1\/automation/)[1].raw)).toEqual({
      status: "AUTOMATION_ENABLED",
      auto_reply_min_rating: 3,
      auto_reply_max_rating: 5,
    });
  });

  test("automation: an impossible range is stopped client-side; nothing is sent", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const auto = page.getByRole("region", { name: /review reply automation/i });
    await auto.getByLabel(/^minimum rating/i).fill("5");
    await auto.getByLabel(/^maximum rating/i).fill("3");
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    await expect(auto.getByText(/maximum rating can.t be lower than the minimum/i)).toBeVisible();
    expect(mock.count(/PUT \/gmb\/locations\/loc-1\/automation/)).toBe(0);
  });

  test("the two settings save independently: a failing context save leaves the automation form working", async ({ page }) => {
    const { mock } = await start(page);
    mock.failNext("PUT", /\/context$/, 500);
    await page.goto(LOC("loc-1"));
    const ctx = page.getByRole("region", { name: /business context/i });
    const auto = page.getByRole("region", { name: /review reply automation/i });
    await ctx.getByLabel(/^category/i).fill("Cafe");
    await ctx.getByRole("button", { name: /save business context/i }).click();
    await expect(ctx.getByRole("alert")).toContainText(/server had a problem/i);
    await expect(auto.getByRole("alert")).toHaveCount(0);
    await auto.getByLabel(/^minimum rating/i).fill("1");
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    await expect(auto.getByText(/automation settings saved/i)).toBeVisible();
    expect(mock.count(/PUT \/gmb\/locations\/loc-1\/context/)).toBe(1); // the failed save was never retried
  });
});

/* =========================================================== D2. GMB-9G: automation consent */

test.describe("automated publishing consent (GMB-9D/9G)", () => {
  // FRONTEND-12H-2 renamed the card "Automatic review replies" (post auto-approval got its own card).
  const status = (page: Page) => page.getByRole("region", { name: /automatic review replies/i });

  test("grant: opens a confirmation dialog with the exact consent text, sends consent_text_version, and turns automation ON", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const section = status(page);
    await expect(section.getByText(/suggestions only/i)).toBeVisible();
    await expect(section.getByText(/automation is on for this location/i)).toHaveCount(0);

    await section.getByRole("button", { name: /grant automation consent/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(/i authorize sendlo to automatically generate and publish replies/i);
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/automation\/consent$/)).toBe(0); // nothing sent before confirming

    await dialog.getByRole("button", { name: /i agree — turn on automatic replies/i }).click();
    await expect(section.getByText(/automation is on for this location/i)).toBeVisible();
    const sent = JSON.parse(mock.requests(/POST \/gmb\/locations\/loc-1\/automation\/consent$/)[0].raw);
    // GMB-9H/9I: not merely "some non-empty string" — the EXACT backend-provided current value.
    expect(sent.consent_text_version).toBe(CONSENT_TEXT_VERSION);
    await expect(section.getByText(/^granted:/i)).toBeVisible();
  });

  test("GMB-9H/9I: current_consent_text_version is discoverable via GET automation before any grant has ever been made", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    await expect(status(page).getByText(/suggestions only/i)).toBeVisible();
    const res = await page.evaluate(async () => {
      const r = await fetch("/api/v1/gmb/locations/loc-1/automation", { headers: { Authorization: "Bearer e2e-refresh" } });
      return r.json();
    });
    expect(res.data.current_consent_text_version).toBe(CONSENT_TEXT_VERSION);
    expect(res.data.automation_consent).toBeNull(); // discoverable even with no consent ever granted
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/automation\/consent$/)).toBe(0); // this call alone granted nothing
  });

  test("GMB-9H/9I: a stale consent_text_version is rejected by the backend with a 422 the frontend surfaces as an error, never a silent success", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const section = status(page);
    await section.getByRole("button", { name: /grant automation consent/i }).click();
    const dialog = page.getByRole("alertdialog");
    // Directly exercise the mock's own version check (proves the BACKEND rejects a mismatch — the
    // frontend itself never submits a stale value, already proven above and at the unit level).
    const res = await page.evaluate(async () => {
      const r = await fetch("/api/v1/gmb/locations/loc-1/automation/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer e2e-refresh" },
        body: JSON.stringify({ consent_text_version: "a-deliberately-stale-version" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    await dialog.getByRole("button", { name: /^cancel$/i }).click();
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/automation\/consent$/)).toBe(1); // the probe above, nothing from the UI
    await expect(section.getByText(/suggestions only/i)).toBeVisible(); // never silently flipped to ON
  });

  test("revoke: requires confirmation, then returns to suggestions-only and shows the revoked time", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1"));
    const section = status(page);
    await section.getByRole("button", { name: /grant automation consent/i }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: /i agree — turn on automatic replies/i }).click();
    await expect(section.getByText(/automation is on for this location/i)).toBeVisible();

    await section.getByRole("button", { name: /revoke automation consent/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(/stops all automatic 4–5★ replies for this location immediately/i);
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/automation\/consent\/revoke$/)).toBe(0);

    await dialog.getByRole("button", { name: /^revoke consent$/i }).click();
    await expect(section.getByText(/suggestions only/i)).toBeVisible();
    await expect(section.getByText(/automation is on for this location/i)).toHaveCount(0);
    await expect(section.getByText(/^revoked:/i)).toBeVisible();
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/automation\/consent\/revoke$/)).toBe(1);
  });

  test("a location that already has active consent loads straight into the ON state, offering Revoke not Grant", async ({ page }) => {
    const { mock } = await start(page);
    mock.consents["loc-1"] = { granted_at: "2026-09-20T10:00:00Z", granted_by_user_id: "owner-1", effective_from: "2026-09-20T10:00:00Z", revoked_at: null, revoked_by_user_id: null, consent_text_version: "gmb-reply-automation-consent-2026-09-21-v1" };
    (mock.automations["loc-1"] ??= { gmb_location_id: "loc-1", status: "AUTOMATION_ENABLED", auto_reply_min_rating: 3, auto_reply_max_rating: 5, reply_mode: "APPROVAL_REQUIRED" }).reply_mode = "AUTO_4_5";

    await page.goto(LOC("loc-1"));
    const section = status(page);
    await expect(section.getByText(/automation is on for this location/i)).toBeVisible();
    await expect(section.getByRole("button", { name: /revoke automation consent/i })).toBeVisible();
    await expect(section.getByRole("button", { name: /grant automation consent/i })).toHaveCount(0);
  });
});

/* ========================================================================== E. reviews */

test.describe("reviews", () => {
  test.slow();

  test("list, pagination (from metadata.total) and browser back/forward across pages", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 25);
    await page.goto(LOC("loc-1", "reviews"));
    const nav = page.getByRole("navigation", { name: /reviews pagination/i });
    await expect(nav).toContainText("Page 1 of 2 · 25 reviews");
    await expect(page.getByRole("listitem").filter({ hasText: /Reviewer \d+/ })).toHaveCount(20);

    await nav.getByRole("link", { name: /next/i }).click();
    await page.waitForURL(/page=2/);
    await expect(nav).toContainText("Page 2 of 2");
    await expect(page.getByRole("listitem").filter({ hasText: /Reviewer \d+/ })).toHaveCount(5);

    await page.goBack();
    await expect(nav).toContainText("Page 1 of 2");
    await page.goForward();
    await expect(nav).toContainText("Page 2 of 2");
    // the list never asks for reply state
    expect(mock.count(/GET \/gmb\/reviews\/[^/]+\/reply/)).toBe(0);
  });

  test("GMB-9H/9I: list rows show workflow status/origin straight from review.reply — zero per-row reply requests", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 3);
    mock.seedReply("rev-1", { workflow_status: "PUBLISHED", origin: "AUTOMATION", published_text: "Thanks!" });
    mock.seedReply("rev-2", { workflow_status: "APPROVED", origin: "OWNER" });
    // rev-3 gets no reply at all — the "no badge" case.
    await page.goto(LOC("loc-1", "reviews"));
    const row = (t: string) => page.getByRole("listitem").filter({ hasText: t });
    await expect(row("Reviewer 1")).toContainText("Published");
    await expect(row("Reviewer 1")).toContainText("Automated");
    await expect(row("Reviewer 2")).toContainText("Approved");
    await expect(row("Reviewer 2")).toContainText("Manual");
    await expect(row("Reviewer 3")).not.toContainText("Automated");
    await expect(row("Reviewer 3")).not.toContainText("Manual");
    await page.waitForTimeout(500);
    expect(mock.count(/GET \/gmb\/locations\/loc-1\/reviews/)).toBe(1); // one list fetch...
    expect(mock.count(/GET \/gmb\/reviews\/[^/]+\/reply/)).toBe(0); // ...zero per-row reply fetches
  });

  test("GMB-9H/9I: a held automation attempt (hold_reason present, workflow_status unchanged) is flagged 'Needs attention' in the list", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedReply("rev-1", { workflow_status: "APPROVED", origin: "AUTOMATION", approved_by: "AUTOMATION_RULE", hold_reason: "CONSENT_REVOKED" });
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("Needs attention")).toBeVisible();

    // Opening the review shows the SAME workflow status and an explanation of the hold — list/detail parity.
    await page.getByRole("link", { name: /reviewer 1/i }).click();
    await expect(page.getByRole("heading", { name: /your reply/i })).toBeVisible();
    await expect(page.getByText(/couldn't publish this automatically/i)).toBeVisible();
    await expect(page.getByText(/automation consent was revoked before this could be published/i)).toBeVisible();
  });

  test("empty location → 'No reviews yet'", async ({ page }) => {
    await start(page);
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("No reviews yet")).toBeVisible();
  });

  test("sync: 'Sync queued' never claims the reviews are updated; a manual check + finished sync refreshes the list", async ({ page }) => {
    const { mock } = await start(page);
    // GMB-I1-PHASE-2/3: the backend now atomically sets PENDING at queue time, and only an ELIGIBLE
    // location (enabled + connected account + a Google resource) can be queued at all — loc-1 defaults
    // to disabled (see `GmbBackendModel.seedDefaultLocations`), so it must be enabled first, exactly
    // like a real owner would before this flow is reachable.
    mock.locations.find((l) => l.id === "loc-1")!.enabled = true;
    mock.seedReviews("loc-1", 2);
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("Reviewer 1")).toBeVisible();
    const listGets = () => mock.count(/GET \/gmb\/locations\/loc-1\/reviews/);
    const discovery = () => mock.count(/GET \/gmb\/accounts\/acc-1\/locations/);
    expect(listGets()).toBe(1);

    await btn(page, "Sync reviews").click();
    await expect(page.getByText(/sync queued/i)).toBeVisible();
    await expect(page.getByText(/aren.t updated yet/i)).toBeVisible();
    await page.waitForTimeout(2000); // no timers: nothing else happens on its own
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/sync/)).toBe(1);
    expect(listGets()).toBe(1);
    expect(discovery()).toBe(1);
    // The backend really did set PENDING atomically with the queue — not a test-only fiction.
    expect(mock.locations.find((l) => l.id === "loc-1")?.review_sync_status).toBe("PENDING");

    // the sync is still queued: a manual check reports it, and does NOT refetch the list
    await btn(page, /check sync status/i).click();
    await expect(page.getByText(/still syncing/i)).toBeVisible();
    expect(discovery()).toBe(2);
    expect(listGets()).toBe(1);

    // it completes on the (fake) backend; the next manual check picks it up and refreshes the list
    mock.finishSync("loc-1", "OK", 3);
    await btn(page, /check sync status/i).click();
    await expect(page.getByText("Newly Synced").first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: /reviews pagination/i })).toContainText("5 reviews");
    expect(listGets()).toBe(2);
    expect(discovery()).toBe(3);
  });

  for (const terminal of ["PARTIAL", "FAILED"] as const) {
    test(`sync: a ${terminal} terminal result also stops 'still syncing' and is shown, without ever invalidating the list`, async ({
      page,
    }) => {
      const { mock } = await start(page);
      mock.locations.find((l) => l.id === "loc-1")!.enabled = true;
      mock.seedReviews("loc-1", 1);
      await page.goto(LOC("loc-1", "reviews"));
      const listGets = () => mock.count(/GET \/gmb\/locations\/loc-1\/reviews/);
      await expect(page.getByText("Reviewer 1")).toBeVisible();

      await btn(page, "Sync reviews").click();
      await expect(page.getByText(/sync queued/i)).toBeVisible();
      await btn(page, /check sync status/i).click();
      await expect(page.getByText(/still syncing/i)).toBeVisible();

      mock.finishSync("loc-1", terminal);
      await btn(page, /check sync status/i).click();
      await expect(page.getByText(/still syncing/i)).toHaveCount(0);
      await expect(page.getByText(terminal === "PARTIAL" ? "Partially synced" : "Failed")).toBeVisible();
      if (terminal === "FAILED") {
        await expect(page.getByText(/rate limit reached/i)).toBeVisible(); // finishSync's own sanitized error copy
      }
      // A terminal result IS still a completion — the list is invalidated exactly once, same as the OK case
      // (already proven request-by-request above); here just confirm it happened at all, not zero times.
      expect(listGets()).toBeGreaterThanOrEqual(2);
    });
  }

  test("sync: a disabled location is refused with 409 before ever being queued", async ({ page }) => {
    // loc-1 is disabled by default — no arrange needed; this IS the eligibility gate's own default case.
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("Reviewer 1")).toBeVisible();

    await btn(page, "Sync reviews").click();

    await expect(alerts(page).filter({ hasText: /can.t be synced right now/i })).toBeVisible();
    await expect(page.getByText(/sync queued/i)).toHaveCount(0);
    expect(mock.locations.find((l) => l.id === "loc-1")?.review_sync_status).not.toBe("PENDING");
    expect(mock.count(/GET \/gmb\/locations\/loc-1\/reviews/)).toBe(1); // never re-fetched
  });

  test("sync: a disconnected account is refused with 409, without disturbing the page already loaded", async ({ page }) => {
    const { mock } = await start(page);
    mock.locations.find((l) => l.id === "loc-1")!.enabled = true;
    mock.seedReviews("loc-1", 1);
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("Reviewer 1")).toBeVisible();
    // Disconnect AFTER the page has already loaded — isolates the sync eligibility gate itself from the
    // separate (already-covered elsewhere) "a disconnected account's own UI" behavior.
    mock.accounts[0].connected = false;

    await btn(page, "Sync reviews").click();

    await expect(alerts(page).filter({ hasText: /can.t be synced right now/i })).toBeVisible();
    await expect(page.getByText(/sync queued/i)).toHaveCount(0);
    expect(mock.locations.find((l) => l.id === "loc-1")?.review_sync_status).not.toBe("PENDING");
  });

  test("sync: a location with no Google resource (expired Content) is refused with 409", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-4", 1); // loc-4 is enabled, but google_location_resource is already null by default
    await page.goto(LOC("loc-4", "reviews"));
    await expect(page.getByText("Reviewer 1")).toBeVisible();

    await btn(page, "Sync reviews").click();

    await expect(alerts(page).filter({ hasText: /can.t be synced right now/i })).toBeVisible();
    await expect(page.getByText(/sync queued/i)).toHaveCount(0);
    expect(mock.locations.find((l) => l.id === "loc-4")?.review_sync_status).not.toBe("PENDING");
  });

  test("a rate-limited sync shows friendly copy and is not resent", async ({ page }) => {
    const { mock } = await start(page);
    mock.failNext("POST", /\/sync$/, 429);
    await page.goto(LOC("loc-1", "reviews"));
    await btn(page, "Sync reviews").click();
    await expect(page.getByRole("alert").filter({ hasText: /wait a moment/i })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(mock.count(/POST \/gmb\/locations\/loc-1\/sync/)).toBe(1);
    await expect(page.getByText(/sync queued/i)).toHaveCount(0);
  });

  test("open a review: its text, Google's current reply, and a lazily loaded reply workflow (one reply GET)", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1, { comment: "Great service!", google_reply_comment: "Thanks from Google", google_reply_state: "PENDING" });
    await page.goto(LOC("loc-1", "reviews"));
    await page.getByRole("link", { name: /reviewer 1/i }).click();
    await expect(page.getByText("Great service!")).toBeVisible();
    await expect(page.getByRole("region", { name: /reply currently on google/i })).toContainText("Thanks from Google");
    await expect(page.getByRole("heading", { name: /your reply/i })).toBeVisible();
    expect(mock.count(/GET \/gmb\/reviews\/rev-1\/reply/)).toBe(1);
  });

  test("stale review (deep link): 'no longer available', detail closed, list shown, nothing stored", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 2);
    await page.goto(REVIEW("loc-1", "rev-gone"));
    await expect(page.getByRole("status").filter({ hasText: "This review is no longer available." })).toBeVisible();
    await expect(page.getByText("Reviewer 1")).toBeVisible();
    expect(page.url()).not.toContain("review=");
    await expect(alerts(page)).toHaveCount(0);
    expect(mock.count(/GET \/gmb\/reviews\/rev-gone\/reply/)).toBe(0);
    expect(await page.evaluate(() => localStorage.getItem("review:lastReviewId") ?? JSON.stringify(Object.keys(localStorage)))).not.toContain("rev-gone");
  });

  test("a review that expires after the list loaded resolves to 'no longer available' when opened", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 2);
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByText("Reviewer 1")).toBeVisible();
    mock.expireReview("rev-1");
    await page.getByRole("link", { name: /reviewer 1/i }).click();
    await expect(page.getByRole("status").filter({ hasText: "This review is no longer available." })).toBeVisible();
    await expect(page.getByText("Reviewer 2")).toBeVisible();
    await expect(page.getByText("Reviewer 1")).toHaveCount(0); // the refreshed list no longer has it
  });
});

/* ========================================================================== F. replies */

test.describe("reply workflow", () => {
  test.slow();

  async function openReview(page: Page, session: Session, over = {}) {
    session.mock.seedReviews("loc-1", 1, { reviewer_display_name: "Jane D.", star_rating: 4, comment: "Lovely coffee.", ...over });
    await page.goto(REVIEW("loc-1", "rev-1"));
    await expect(page.getByRole("heading", { name: /your reply/i })).toBeVisible();
  }
  const publishLike = (page: Page) => page.getByRole("button", { name: /publish|retry|force|overwrite/i });

  test("generate → edit → approve → publish; approve/publish carry no body; Regenerate disappears once approved", async ({ page }) => {
    const s = await start(page);
    await openReview(page, s);
    await expect(page.getByText(/no reply drafted yet/i)).toBeVisible();

    await btn(page, "Generate AI reply").click();
    await expect(page.getByText("AI draft", { exact: true }).first()).toBeVisible();
    await expect(btn(page, "Regenerate")).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0); // no Publish for a GENERATED draft

    await btn(page, "Edit reply").click();
    await page.getByLabel(/reply text/i).fill("Thanks so much, Jane! See you soon.");
    await btn(page, "Save edit").click();
    await expect(page.getByText("Thanks so much, Jane! See you soon.")).toBeVisible();
    await expect(page.getByText("Edited", { exact: true }).first()).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);

    await btn(page, "Approve reply").click();
    await expect(page.getByText(/approved — ready to publish/i)).toBeVisible();
    await expect(btn(page, "Regenerate")).toHaveCount(0);
    await expect(btn(page, "Approve reply")).toHaveCount(0);
    await expect(page.getByText(/published to google/i)).toHaveCount(0); // never claims published early

    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);
    await expect(btn(page, "Regenerate")).toHaveCount(0);

    expect(s.mock.requests(/POST \/gmb\/reviews\/rev-1\/reply\/approve/)[0].raw).toBe("");
    expect(s.mock.requests(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)[0].raw).toBe("");
    expect(JSON.parse(s.mock.requests(/PUT \/gmb\/reviews\/rev-1\/reply/)[0].raw)).toEqual({ reply_text: "Thanks so much, Jane! See you soon." });
    expect(s.mock.count(/GET \/gmb\/locations\/loc-1\/reviews/)).toBe(0); // the list is not touched by reply actions
    expect(s.errors).toEqual([]);
  });

  test("GMB-9H/9I §14: publishing invalidates the reviews list cache — reopening it shows the review as Published, not stale", async ({ page }) => {
    const s = await start(page);
    s.mock.seedReviews("loc-1", 1, { reviewer_display_name: "Jane D.", star_rating: 4, comment: "Lovely coffee." });
    // Visit the list FIRST so its cache entry exists (and is later invalidated by the publish below).
    await page.goto(LOC("loc-1", "reviews"));
    await expect(page.getByRole("listitem").filter({ hasText: "Jane D." })).toBeVisible();
    await expect(page.getByText("Published", { exact: true })).toHaveCount(0);

    await page.goto(REVIEW("loc-1", "rev-1"));
    await expect(page.getByRole("heading", { name: /your reply/i })).toBeVisible();
    await btn(page, "Generate AI reply").click();
    await btn(page, "Approve reply").click();
    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();

    await page.getByRole("link", { name: /all reviews/i }).click();
    await page.waitForURL((url) => !url.search.includes("review="));
    const row = page.getByRole("listitem").filter({ hasText: "Jane D." });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Published"); // refreshed, not the pre-publish cache
  });

  test("regenerate is available only before approval", async ({ page }) => {
    const s = await start(page);
    await openReview(page, s);
    await btn(page, "Generate AI reply").click();
    await btn(page, "Regenerate").click();
    await expect(page.getByText(/draft 2/)).toBeVisible();
    await btn(page, "Approve reply").click();
    await expect(page.getByText(/approved — ready to publish/i)).toBeVisible();
    await expect(btn(page, "Regenerate")).toHaveCount(0);
    expect(s.mock.count(/POST \/gmb\/reviews\/rev-1\/reply\/regenerate/)).toBe(1);
  });

  test("PUBLISH_FAILED: neutral message + user-initiated Retry Publish (never automatic), no Regenerate", async ({ page }) => {
    const s = await start(page);
    s.mock.queueReplyOutcome("rev-1", "fail", "success");
    await openReview(page, s);
    await btn(page, "Generate AI reply").click();
    await btn(page, "Approve reply").click();
    await btn(page, "Publish to Google").click();

    await expect(btn(page, "Retry Publish")).toBeVisible();
    await expect(page.getByText(/google did not confirm the reply as submitted/i)).toBeVisible();
    await expect(page.getByText(/nothing was published|not published/i)).toHaveCount(0);
    await expect(btn(page, "Regenerate")).toHaveCount(0);
    await expect(btn(page, "Edit reply")).toBeVisible();
    await page.waitForTimeout(1500);
    expect(s.mock.count(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)).toBe(1);

    await btn(page, "Retry Publish").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    expect(s.mock.count(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)).toBe(2);
  });

  test("CONFLICT: explained, Google's reply shown, Edit only; recovery is explicit Edit → Approve → Publish", async ({ page }) => {
    const s = await start(page);
    s.mock.queueReplyOutcome("rev-1", "conflict");
    await openReview(page, s);
    await btn(page, "Generate AI reply").click();
    await btn(page, "Approve reply").click();
    await btn(page, "Publish to Google").click();

    await expect(page.getByText(/google already has a different reply for this review/i).first()).toBeVisible();
    await expect(page.getByText(/won.t overwrite it/i)).toBeVisible();
    await expect(page.getByText(/edit it, approve it again, then publish/i)).toBeVisible();
    await expect(page.getByText(/posted directly on Google/).first()).toBeVisible(); // Google's current reply, from the review
    await expect(publishLike(page)).toHaveCount(0); // no Publish, no Retry, no Force
    await expect(btn(page, "Approve reply")).toHaveCount(0);
    await expect(btn(page, "Regenerate")).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(s.mock.count(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)).toBe(1); // nothing retried on its own

    // explicit recovery
    await btn(page, "Edit reply").click();
    await btn(page, "Save edit").click(); // even unchanged text is a valid save
    await expect(btn(page, "Approve reply")).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);
    await btn(page, "Approve reply").click();
    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    const order = s.mock.log.filter((r) => /\/reply/.test(r.path) && r.method !== "GET").map((r) => `${r.method} ${r.path.split("/reply")[1] || "/"}`);
    expect(order).toEqual(["POST /", "POST /approve", "POST /publish", "PUT /", "POST /approve", "POST /publish"]);
  });

  test("a rate-limited publish shows friendly copy, stays publishable, and is not resent", async ({ page }) => {
    const s = await start(page);
    s.mock.queueReplyOutcome("rev-1", "ratelimit");
    await openReview(page, s);
    await btn(page, "Generate AI reply").click();
    await btn(page, "Approve reply").click();
    await btn(page, "Publish to Google").click();
    await expect(page.getByRole("alert").filter({ hasText: /wait a moment/i })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(s.mock.count(/POST \/gmb\/reviews\/rev-1\/reply\/publish/)).toBe(1);
    await expect(btn(page, "Publish to Google")).toBeEnabled();
  });

  test("an invalid edit is explained and the typed text survives", async ({ page }) => {
    const s = await start(page);
    await openReview(page, s);
    await btn(page, "Generate AI reply").click();
    await btn(page, "Edit reply").click();
    await page.getByLabel(/reply text/i).fill("Hi!!");
    await btn(page, "Save edit").click();
    await expect(page.getByRole("alert").filter({ hasText: /at least 5 characters/i })).toBeVisible();
    await expect(page.getByLabel(/reply text/i)).toHaveValue("Hi!!");
  });
});

/* ============================================================================ G. posts */

test.describe("local posts", () => {
  test.slow();

  const publishLike = (page: Page) => page.getByRole("button", { name: /publish|retry|force|overwrite/i });

  async function generate(page: Page, type: "UPDATE" | "OFFER" | "EVENT", fields: Record<string, string> = {}) {
    await page.goto(LOC("loc-1", "posts"));
    await btn(page, /generate post/i).click();
    await page.getByLabel(/^post type/i).selectOption(type);
    for (const [label, value] of Object.entries(fields)) await page.getByLabel(new RegExp(`^${label}`, "i")).fill(value);
    await btn(page, "Generate post").click();
  }

  test("generate UPDATE → the draft opens; it can be edited, approved and published (no body on approve/publish)", async ({ page }) => {
    const { mock, errors } = await start(page);
    await generate(page, "UPDATE", { topic: "New autumn menu", "cta text": "Try it today" });
    await expect(page.getByText("AI draft", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/New autumn menu — draft/).first()).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);
    expect(JSON.parse(mock.requests(/posts\/generate/)[0].raw)).toEqual({ post_type: "UPDATE", topic: "New autumn menu", cta_text: "Try it today" });
    expect(mock.count(/GET \/gmb\/posts\//)).toBe(0); // the generated draft is opened from cache, not re-fetched

    await btn(page, "Approve post").click();
    await expect(page.getByText(/approved — ready to publish/i)).toBeVisible();
    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);
    expect(mock.requests(/POST \/gmb\/posts\/[^/]+\/approve/)[0].raw).toBe("");
    expect(mock.requests(/POST \/gmb\/posts\/[^/]+\/publish/)[0].raw).toBe("");
    expect(errors).toEqual([]);
  });

  test("OFFER needs offer details; EVENT needs event details; neither can ever be published", async ({ page }) => {
    const { mock } = await start(page);
    for (const [type, label, detail] of [["OFFER", "offer details", "20% off all pastries"], ["EVENT", "event details", "Latte art night, Friday 7pm"]] as const) {
      await page.goto(LOC("loc-1", "posts"));
      await btn(page, /generate post/i).click();
      await page.getByLabel(/^post type/i).selectOption(type);
      await expect(page.getByRole("note")).toContainText(/can.t publish them to google yet/i);
      await btn(page, "Generate post").click(); // empty details → client-side validation, nothing sent
      await expect(page.getByText(new RegExp(`describe the ${type.toLowerCase()}`, "i"))).toBeVisible();
      expect(mock.count(/posts\/generate/)).toBe(type === "OFFER" ? 0 : 1);
      await page.getByLabel(new RegExp(`^${label}`, "i")).fill(detail);
      await btn(page, "Generate post").click();

      await expect(page.getByRole("note").filter({ hasText: /can.t publish (offer|event) posts to google yet/i })).toBeVisible();
      await btn(page, "Approve post").click();
      await expect(page.getByText(/^approved/i).first()).toBeVisible();
      await expect(publishLike(page)).toHaveCount(0); // not disabled — absent
      await expect(page.getByText(/ready to publish/i)).toHaveCount(0);
      await expect(btn(page, "Edit post")).toBeVisible();
    }
    expect(mock.count(/POST \/gmb\/posts\/[^/]+\/publish/)).toBe(0);
  });

  test("OFFER / EVENT posts in every state never show a publish control and never send a publish request", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p-offer", gmb_location_id: "loc-1", post_type: "OFFER", workflow_status: "APPROVED", approved_body: "Offer body text here." });
    mock.seedPost({ id: "p-event", gmb_location_id: "loc-1", post_type: "EVENT", workflow_status: "PUBLISH_FAILED", publish_error: "Publishing EVENT posts is not currently supported" });
    for (const id of ["p-offer", "p-event"]) {
      await page.goto(POST("loc-1", id));
      await expect(page.getByRole("note")).toContainText(/can.t publish/i);
      await expect(publishLike(page)).toHaveCount(0);
      await expect(page.getByText(/retry publish/i)).toHaveCount(0);
      await expect(btn(page, "Edit post")).toBeVisible();
    }
    expect(mock.count(/publish/)).toBe(0);
  });

  test("list rows come from the list response alone: statuses inline, Google's side separate, no per-post requests", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", title: "Live one", workflow_status: "PUBLISHED", published_at: "2026-09-15T10:00:00+00:00" });
    mock.seedPost({ id: "p2", gmb_location_id: "loc-1", title: "Unsure one", workflow_status: "PUBLISH_UNKNOWN" });
    mock.seedPost({ id: "p3", gmb_location_id: "loc-1", title: "Weekend sale", post_type: "OFFER" });
    await page.goto(LOC("loc-1", "posts"));
    const row = (t: string) => page.getByRole("listitem").filter({ hasText: t });
    await expect(row("Live one")).toContainText("On Google: Published on Google");
    await expect(row("Unsure one")).toContainText("Publish outcome unknown");
    await expect(row("Unsure one")).toContainText("On Google: Google outcome not confirmed");
    await expect(row("Weekend sale")).toContainText(/can.t be published from sendlo yet/i);
    await page.waitForTimeout(800);
    expect(mock.count(/GET \/gmb\/posts\//)).toBe(0);
    expect(mock.count(/GET \/gmb\/locations\/loc-1\/posts/)).toBe(1);
  });

  test("a body-only edit still carries the title, CTA text and structured CTA (full replacement)", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p-cta", gmb_location_id: "loc-1", title: "Original title", body: "Original body text for the post.", cta_text: "Order now", workflow_status: "EDITED", edited_title: "Original title", edited_body: "Original body text for the post.", edited_cta_text: "Order now", edited_cta_action_type: "ORDER", edited_cta_url: "https://example.com/order" });
    await page.goto(POST("loc-1", "p-cta"));
    await btn(page, "Edit post").click();
    await expect(page.getByLabel(/^button type/i)).toHaveValue("ORDER");
    await expect(page.getByLabel(/^button link/i)).toHaveValue("https://example.com/order");
    await page.getByLabel(/^post text/i).fill("A brand new body, long enough to save.");
    await btn(page, "Save edit").click();
    await expect(page.getByText("A brand new body, long enough to save.")).toBeVisible();

    const put = JSON.parse(mock.requests(/PUT \/gmb\/posts\/p-cta/)[0].raw);
    expect(put).toEqual({
      title: "Original title",
      body: "A brand new body, long enough to save.",
      cta_text: "Order now",
      cta_action_type: "ORDER",
      cta_url: "https://example.com/order",
    });
    expect(mock.posts.find((p) => p.id === "p-cta")?.edited_cta_action_type).toBe("ORDER"); // the backend still has the CTA
  });

  test("structured CTA: validation, every link type, CALL/NONE carry no link, and switching clears the stale link", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1" });
    await page.goto(POST("loc-1", "p1"));
    await btn(page, "Edit post").click();
    const type = page.getByLabel(/^button type/i);
    const link = page.getByLabel(/^button link/i);

    // exactly the six types (+ none) — no GET_OFFER
    expect(await type.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual(["NONE", "BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"]);

    await type.selectOption("BOOK");
    await btn(page, "Save edit").click();
    await expect(page.getByText(/enter the link this button should open/i)).toBeVisible();
    await link.fill("ftp://example.com/book");
    await btn(page, "Save edit").click();
    await expect(page.getByText(/must start with http:\/\/ or https:\/\//i)).toBeVisible();
    expect(mock.count(/PUT \/gmb\/posts\/p1/)).toBe(0);

    // the stale link is cleared in state when moving to a type that carries none
    await link.fill("https://example.com/book");
    await type.selectOption("CALL");
    await expect(link).toHaveCount(0);
    await type.selectOption("ORDER");
    await expect(page.getByLabel(/^button link/i)).toHaveValue("");
    await type.selectOption("CALL");
    await btn(page, "Save edit").click();
    await expect(page.getByText(/dials this location.s phone number|uses this location.s phone number/i).first()).toBeVisible();
    expect(JSON.parse(mock.requests(/PUT \/gmb\/posts\/p1/)[0].raw)).toMatchObject({ cta_action_type: "CALL", cta_url: null });

    // each link type saves with a valid link; NONE clears the CTA with explicit nulls
    for (const t of ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"]) {
      await btn(page, "Edit post").click();
      await page.getByLabel(/^button type/i).selectOption(t);
      await page.getByLabel(/^button link/i).fill(`https://example.com/${t.toLowerCase()}`);
      await btn(page, "Save edit").click();
      await expect(page.getByText(new RegExp(`https://example.com/${t.toLowerCase()}`))).toBeVisible();
    }
    await btn(page, "Edit post").click();
    await page.getByLabel(/^button type/i).selectOption("NONE");
    await btn(page, "Save edit").click();
    await expect(page.getByText("No button")).toBeVisible();
    const puts = mock.requests(/PUT \/gmb\/posts\/p1/).map((r) => JSON.parse(r.raw));
    expect(puts.at(-1)).toMatchObject({ cta_action_type: null, cta_url: null });
    for (const body of puts) expect(Object.keys(body).sort()).toEqual(["body", "cta_action_type", "cta_text", "cta_url", "title"]);
  });

  test("PUBLISH_FAILED: neutral wording and a user-initiated Retry (UPDATE only)", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.queuePostOutcome("p1", "fail", "success");
    await page.goto(POST("loc-1", "p1"));
    await btn(page, "Publish to Google").click();
    await expect(btn(page, "Retry Publish")).toBeVisible();
    await expect(page.getByText(/google did not confirm the post as submitted/i)).toBeVisible();
    await expect(page.getByText(/nothing was published|no post was created|not published/i)).toHaveCount(0);
    await expect(page.getByText(/couldn.t confirm whether this post was created/i)).toHaveCount(0); // not UNKNOWN
    await page.waitForTimeout(1500);
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(1);
    await btn(page, "Retry Publish").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(2);
  });

  test("PUBLISH_UNKNOWN: strong warning, Edit only, nothing automatic; recovery is explicit Edit → Save → Approve → Publish", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.queuePostOutcome("p1", "unknown", "success");
    await page.goto(POST("loc-1", "p1"));
    await btn(page, "Publish to Google").click();

    const warning = page.getByRole("alert").filter({ hasText: /couldn.t confirm whether this post was created on google/i });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText(/google may already have created this post/i);
    await expect(warning).toContainText(/check google business profile directly before editing and republishing/i);
    await expect(warning).toContainText(/does not fix or remove any post that may already exist/i);
    await expect(publishLike(page)).toHaveCount(0);
    await expect(btn(page, "Approve post")).toHaveCount(0);
    // Edit is the ONLY workflow control on the page
    await expect(page.getByRole("button", { name: /^(edit post|approve post|publish to google|retry publish)$/i })).toHaveCount(1);
    await expect(btn(page, "Edit post")).toBeVisible();

    await page.waitForTimeout(2000); // no reconciliation, no retry — however long it sits
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(1);
    expect(mock.requests(/(PUT|POST) \/gmb\/posts\/p1(\/approve)?$/).length).toBe(0);
    expect(mock.count(/GET \/gmb\/posts\/p1$/)).toBeLessThanOrEqual(2); // the initial load + the single post-failure re-read

    await btn(page, "Edit post").click();
    await btn(page, "Save edit").click();
    await expect(warning).toHaveCount(0);
    await expect(btn(page, "Approve post")).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0); // still nothing to publish until approved
    await btn(page, "Approve post").click();
    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    const order = mock.log.filter((r) => /posts\/p1/.test(r.path) && r.method !== "GET").map((r) => `${r.method} ${r.path.split("/p1")[1] || "/"}`);
    expect(order).toEqual(["POST /publish", "PUT /", "POST /approve", "POST /publish"]);
  });

  test("a stale publish (server already in PUBLISH_UNKNOWN) shows the workflow message and flips the UI — no retry", async ({ page }) => {
    const { mock } = await start(page);
    const post = mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    await page.goto(POST("loc-1", "p1"));
    await expect(btn(page, "Publish to Google")).toBeVisible();
    post.workflow_status = "PUBLISH_UNKNOWN"; // the backend moved on while the page was open
    await btn(page, "Publish to Google").click();
    await expect(page.getByRole("alert").filter({ hasText: /couldn.t confirm whether this post was created/i })).toBeVisible();
    await expect(publishLike(page)).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(1);
  });

  test("a rate-limited post publish shows friendly copy, stays publishable and is not resent", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.queuePostOutcome("p1", "ratelimit");
    await page.goto(POST("loc-1", "p1"));
    await btn(page, "Publish to Google").click();
    await expect(page.getByRole("alert").filter({ hasText: /wait a moment/i })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(1);
    await expect(btn(page, "Publish to Google")).toBeEnabled();
  });

  test("stale post (deep link): 'no longer available', detail closed, list shown, nothing stored", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p-here", gmb_location_id: "loc-1", title: "Still here" });
    await page.goto(POST("loc-1", "p-gone"));
    await expect(page.getByRole("status").filter({ hasText: "This post is no longer available." })).toBeVisible();
    await expect(page.getByText("Still here").first()).toBeVisible();
    expect(page.url()).not.toContain("post=");
    await expect(alerts(page)).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(Object.keys(localStorage)))).not.toContain("p-gone");
  });

  test("a post that disappears after the list loaded resolves to 'no longer available' when opened", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", title: "Going away" });
    mock.seedPost({ id: "p2", gmb_location_id: "loc-1", title: "Staying" });
    await page.goto(LOC("loc-1", "posts"));
    await expect(page.getByText("Going away").first()).toBeVisible();
    mock.expirePost("p1");
    await page.getByRole("link", { name: /going away/i }).click();
    await expect(page.getByRole("status").filter({ hasText: "This post is no longer available." })).toBeVisible();
    await expect(page.getByText("Staying").first()).toBeVisible();
  });

  test("post list pagination from metadata.total", async ({ page }) => {
    const { mock } = await start(page);
    for (let i = 0; i < 23; i++) mock.seedPost({ id: `p${i}`, gmb_location_id: "loc-1", title: `Post ${i}` });
    await page.goto(LOC("loc-1", "posts"));
    const nav = page.getByRole("navigation", { name: /posts pagination/i });
    await expect(nav).toContainText("Page 1 of 2 · 23 posts");
    await nav.getByRole("link", { name: /next/i }).click();
    await expect(nav).toContainText("Page 2 of 2");
  });
});

/* ================================================== H1. one-time scheduling (GMB-10H-5 integration) */

test.describe("one-time scheduling", () => {
  test.slow();

  test("create → SCHEDULED is shown; reschedule prefills the current schedule and bumps its version; cancel needs confirmation", async ({ page }) => {
    const { mock, errors } = await start(page);
    mock.seedPost({ id: "post-sched", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    await page.goto(POST("loc-1", "post-sched"));

    await btn(page, "Schedule for later").click();
    const dialog = page.getByRole("dialog", { name: /schedule this post/i });
    await dialog.getByLabel(/^date$/i).fill(futureDate(10));
    await dialog.getByLabel(/^time$/i).fill("09:00");
    await pickTimezone(page, /schedule timezone/i, "New York", /america\/new york/i);
    await dialog.getByRole("button", { name: /^schedule$/i }).click();

    await expect(page.getByText("Scheduled")).toBeVisible();
    // Scoped to the schedule's own <dl> — the (still-mounted-but-closed) dialog's confirmation preview
    // text renders the same "…at 09:00" string alongside it and would otherwise collide.
    await expect(page.locator("dl").filter({ hasText: "Local time" })).toContainText("09:00");
    expect(JSON.parse(mock.requests(/POST \/gmb\/posts\/post-sched\/schedule/)[0].raw)).toMatchObject({ time_zone: "America/New_York" });

    // Reschedule: the dialog starts from the schedule that already exists.
    await btn(page, "Reschedule").click();
    const reDialog = page.getByRole("dialog", { name: /reschedule this post/i });
    await expect(reDialog.getByLabel(/^time$/i)).toHaveValue("09:00");
    await reDialog.getByLabel(/^time$/i).fill("11:00");
    await reDialog.getByRole("button", { name: /^reschedule$/i }).click();
    // Scoped to the schedule's own <dl> — the (still-mounted-but-closed) dialog's confirmation preview
    // text renders the same "…at 11:00" string alongside it and would otherwise collide.
    await expect(page.locator("dl").filter({ hasText: "Local time" })).toContainText("11:00");
    expect(JSON.parse(mock.requests(/PUT \/gmb\/posts\/post-sched\/schedule/)[0].raw)).toMatchObject({ version: 1 });

    // Cancel: explicit confirmation, no DELETE before it.
    await btn(page, "Cancel schedule").click();
    const confirmDialog = page.getByRole("alertdialog");
    await expect(confirmDialog).toBeVisible();
    expect(mock.count(/DELETE \/gmb\/posts\/post-sched\/schedule/)).toBe(0);
    await confirmDialog.getByRole("button", { name: /^cancel schedule$/i }).click();
    await expect(page.getByText("Schedule for later")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a stale reschedule (409) shows the conflict message, disables resubmission, and is never blindly retried", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "post-conflict", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.seedSchedule({ id: "sched-c", post_id: "post-conflict", version: 5, scheduled_for_local: `${futureDate(20)}T09:00`, time_zone: "America/New_York" });
    await page.goto(POST("loc-1", "post-conflict"));

    let calls = 0;
    await page.route("**/api/v1/gmb/posts/post-conflict/schedule", async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      calls++;
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "The schedule was changed by someone else; reload it and try again",
          data: null,
          errors: [{ code: "CONFLICT", message: "The schedule was changed by someone else; reload it and try again" }],
          metadata: { request_id: "r", page: null, page_size: null, total: null },
        }),
      });
    });

    await btn(page, "Reschedule").click();
    const dialog = page.getByRole("dialog", { name: /reschedule this post/i });
    await dialog.getByLabel(/^time$/i).fill("13:00");
    await dialog.getByRole("button", { name: /^reschedule$/i }).click();
    await expect(page.getByText(/schedule changed since you opened this dialog/i)).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^reschedule$/i })).toBeDisabled();
    expect(calls).toBe(1);
  });

  test("publish now supersedes the active schedule server-side: no separate cancel request, no stale schedule left showing", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "post-pubnow", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.seedSchedule({ id: "sched-pn", post_id: "post-pubnow", scheduled_for_local: `${futureDate(15)}T09:00`, time_zone: "America/New_York" });
    await page.goto(POST("loc-1", "post-pubnow"));
    await expect(page.getByText("Scheduled")).toBeVisible();

    await btn(page, "Publish to Google").click();
    await expect(page.getByText(/published to google/i)).toBeVisible();
    await expect(page.getByText("Scheduled")).toHaveCount(0);
    expect(mock.count(/DELETE \/gmb\/posts\/post-pubnow\/schedule/)).toBe(0);
    expect(mock.schedules.find((s) => s.id === "sched-pn")!.status).toBe("CANCELLED");
  });

  test("editing a post with an active schedule cancels it (no duplicate cancel request from the UI)", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "post-edit-sched", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    mock.seedSchedule({ id: "sched-edit", post_id: "post-edit-sched", scheduled_for_local: `${futureDate(15)}T09:00`, time_zone: "America/New_York" });
    await page.goto(POST("loc-1", "post-edit-sched"));
    await expect(page.getByText("Scheduled")).toBeVisible();

    await btn(page, "Edit post").click();
    await page.getByLabel(/^post text$/i).fill("A brand new body, long enough to save and to cancel the schedule.");
    await btn(page, "Save edit").click();
    await expect(page.getByText("A brand new body, long enough to save and to cancel the schedule.")).toBeVisible();
    await expect(page.getByText("Scheduled")).toHaveCount(0);
    expect(mock.count(/DELETE \/gmb\/posts\/post-edit-sched\/schedule/)).toBe(0); // cancelled server-side by the edit itself
    expect(mock.schedules.find((s) => s.id === "sched-edit")!.status).toBe("CANCELLED");
  });
});

/* ===================================================== H2. recurring post series (GMB-10H-5 integration) */

test.describe("recurring post series", () => {
  test.slow();

  const SERIES = (loc: string, series: string) => `${LOC(loc, "post-series")}&series=${series}`;

  test("list: empty state, then a created series' recurrence/status/timezone/end-condition on the list row", async ({ page }) => {
    const { mock, errors } = await start(page);
    await page.goto(LOC("loc-1", "post-series"));
    await expect(page.getByText(/no recurring series yet/i)).toBeVisible();

    mock.seedSeries({ id: "series-row", gmb_location_id: "loc-1", frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "WED"], local_time: "09:00", time_zone: "America/New_York", status: "ACTIVE" });
    await page.reload();
    const row = page.getByRole("listitem").filter({ hasText: /weekly on mon, wed/i });
    await expect(row).toContainText("Active");
    await expect(row).toContainText("America/New York");
    await expect(row).toContainText("No end date");
    expect(errors).toEqual([]);
  });

  test("no per-row occurrence or post fetch while the series list is showing", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedSeries({ id: "series-a", gmb_location_id: "loc-1" });
    mock.seedSeries({ id: "series-b", gmb_location_id: "loc-1" });
    await page.goto(LOC("loc-1", "post-series"));
    await expect(page.getByRole("listitem")).toHaveCount(2);
    await page.waitForTimeout(500);
    expect(mock.count(/\/occurrences/)).toBe(0);
    expect(mock.count(/GET \/gmb\/post-series\/series-[ab]$/)).toBe(0);
  });

  test("create a DAILY series → its detail page shows the returned server state, never an invented occurrence", async ({ page }) => {
    const { mock, errors } = await start(page);
    await page.goto(LOC("loc-1", "post-series"));
    await btn(page, "Create series").click();

    const dialog = page.getByRole("dialog", { name: /create a recurring series/i });
    // DAILY is the default recurrence mode and 09:00 the default time — only timezone and start date are required.
    await pickTimezone(page, /series timezone/i, "New York", /america\/new york/i);
    await dialog.getByLabel(/start date/i).fill(futureDate(5));
    await dialog.getByRole("button", { name: /^create series$/i }).click();

    await expect(page).toHaveURL(/series=series-\d+/);
    const heading = page.getByRole("heading", { name: /every day at 09:00/i });
    await expect(heading).toBeVisible();
    await expect(heading.locator("..").getByText("Active", { exact: true })).toBeVisible();
    const body = JSON.parse(mock.requests(/POST \/gmb\/locations\/loc-1\/post-series/)[0].raw);
    expect(body).toMatchObject({ frequency_unit: "DAY", interval: 1, weekdays: [], local_time: "09:00", time_zone: "America/New_York" });
    await expect(page.getByText(/no occurrences yet/i)).toBeVisible(); // the mock never auto-materialises one
    expect(errors).toEqual([]);
  });

  test("create a WEEKLY series with selected weekdays sends the exact backend day codes", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1", "post-series"));
    await btn(page, "Create series").click();

    const dialog = page.getByRole("dialog", { name: /create a recurring series/i });
    await dialog.getByRole("radio", { name: "Weekly on selected days" }).click();
    await dialog.getByRole("checkbox", { name: "Mon" }).click();
    await dialog.getByRole("checkbox", { name: "Fri" }).click();
    await pickTimezone(page, /series timezone/i, "New York", /america\/new york/i);
    await dialog.getByLabel(/start date/i).fill(futureDate(5));
    await dialog.getByRole("button", { name: /^create series$/i }).click();

    await expect(page).toHaveURL(/series=series-\d+/);
    const body = JSON.parse(mock.requests(/POST \/gmb\/locations\/loc-1\/post-series/)[0].raw);
    expect(body).toMatchObject({ frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "FRI"] });
  });

  test("end condition: Never / a date / a post count are mutually exclusive on submit", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(LOC("loc-1", "post-series"));
    await btn(page, "Create series").click();
    const dialog = page.getByRole("dialog", { name: /create a recurring series/i });
    await pickTimezone(page, /series timezone/i, "New York", /america\/new york/i);
    await dialog.getByLabel(/start date/i).fill(futureDate(5));

    await dialog.getByRole("radio", { name: "After a number of posts" }).click();
    await dialog.getByRole("spinbutton", { name: /^number of posts$/i }).fill("10");
    await dialog.getByRole("button", { name: /^create series$/i }).click();
    await expect(page).toHaveURL(/series=series-\d+/);
    const body = JSON.parse(mock.requests(/POST \/gmb\/locations\/loc-1\/post-series/)[0].raw);
    expect(body.max_occurrences).toBe(10);
    expect(body.end_date == null).toBe(true);
  });

  test("a 409 on create (active-series-limit) is explained and preserves the entered input, never blindly retried", async ({ page }) => {
    const { mock } = await start(page);
    for (let i = 0; i < 3; i++) mock.seedSeries({ id: `existing-${i}`, gmb_location_id: "loc-1" });
    let calls = 0;
    await page.route("**/api/v1/gmb/locations/loc-1/post-series", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      calls++;
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "This location already has the maximum of 3 active recurring series",
          data: null,
          errors: [{ code: "CONFLICT", message: "This location already has the maximum of 3 active recurring series" }],
          metadata: { request_id: "r", page: null, page_size: null, total: null },
        }),
      });
    });
    await page.goto(LOC("loc-1", "post-series"));
    await btn(page, "Create series").click();
    const dialog = page.getByRole("dialog", { name: /create a recurring series/i });
    await pickTimezone(page, /series timezone/i, "New York", /america\/new york/i);
    await dialog.getByLabel(/start date/i).fill(futureDate(5));
    await dialog.getByRole("button", { name: /^create series$/i }).click();

    await expect(page.getByText(/maximum of 3 active recurring series/i)).toBeVisible();
    await expect(dialog).toBeVisible(); // the dialog stays open with the input intact, never silently closes
    await expect(dialog.getByLabel(/start date/i)).toHaveValue(futureDate(5));
    expect(calls).toBe(1);
  });

  test("detail: full configuration renders; edit sends only the changed field plus version; pause/resume/cancel render the returned state", async ({ page }) => {
    const { mock, errors } = await start(page);
    mock.seedSeries({ id: "series-full", gmb_location_id: "loc-1", frequency_unit: "DAY", interval: 1, local_time: "09:00", time_zone: "America/New_York", start_date: "2026-10-01", version: 1, status: "ACTIVE" });
    await page.goto(SERIES("loc-1", "series-full"));
    await expect(page.getByText("2026-10-01")).toBeVisible();
    await expect(page.getByText("America/New York")).toBeVisible();

    // Edit — only the field actually changed goes over the wire, plus the required version.
    await btn(page, "Edit").click();
    const editDialog = page.getByRole("dialog", { name: /edit recurring series/i });
    await editDialog.getByLabel(/^time$/i).fill("14:00");
    await editDialog.getByRole("button", { name: /^save changes$/i }).click();
    // Scoped to the title+badges row: the Configuration section below renders its own "Paused"/"Cancelled"
    // *timestamp* row labels once those fields are set, which would otherwise collide with the status badge.
    const header = page.getByRole("heading", { name: /every day at 14:00/i }).locator("..");
    await expect(header).toBeVisible();
    const editBody = JSON.parse(mock.requests(/PUT \/gmb\/post-series\/series-full/)[0].raw);
    expect(editBody).toEqual({ version: 1, local_time: "14:00" });

    // Pause
    await btn(page, "Pause").click();
    await expect(header.getByText("Paused", { exact: true })).toBeVisible();
    await expect(header.getByText(/paused by you/i)).toBeVisible();
    await expect(btn(page, "Edit")).toHaveCount(0); // a paused series can't be edited

    // Resume
    await btn(page, "Resume").click();
    await expect(header.getByText("Active", { exact: true })).toBeVisible();
    await expect(header.getByText(/paused by you/i)).toHaveCount(0);

    // Cancel — explicit confirmation
    await btn(page, "Cancel series").click();
    const confirm = page.getByRole("alertdialog");
    expect(mock.count(/DELETE \/gmb\/post-series\/series-full/)).toBe(0);
    await confirm.getByRole("button", { name: /^cancel series$/i }).click();
    await expect(header.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(btn(page, "Pause")).toHaveCount(0);
    // `canCancelSeries` deliberately still offers Cancel on an already-CANCELLED series (idempotent — see
    // its own comment in gmbPostSeries.ts); only COMPLETED hides it. Not a second confirmation loop: it's
    // still gated behind the same explicit ConfirmDialog — scoped to "main" since the (still-mounted-but-
    // closed) confirmation dialog's own action button shares the exact same accessible name.
    await expect(page.getByRole("main").getByRole("button", { name: "Cancel series" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a 409 on edit (stale version) is explained, disables resubmission, and never blindly retries", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedSeries({ id: "series-stale", gmb_location_id: "loc-1", version: 4 });
    let calls = 0;
    await page.route("**/api/v1/gmb/post-series/series-stale", async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      calls++;
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "The series was changed by someone else; reload it and try again",
          data: null,
          errors: [{ code: "CONFLICT", message: "The series was changed by someone else; reload it and try again" }],
          metadata: { request_id: "r", page: null, page_size: null, total: null },
        }),
      });
    });
    await page.goto(SERIES("loc-1", "series-stale"));
    await btn(page, "Edit").click();
    const dialog = page.getByRole("dialog", { name: /edit recurring series/i });
    await dialog.getByLabel(/^time$/i).fill("16:00");
    await dialog.getByRole("button", { name: /^save changes$/i }).click();
    await expect(page.getByText(/series changed since you opened this dialog/i)).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^save changes$/i })).toBeDisabled();
    expect(calls).toBe(1);
  });

  test("a stale deep link to a cancelled/missing series falls back to the list instead of an error", async ({ page }) => {
    await start(page);
    await page.goto(SERIES("loc-1", "gone"));
    await expect(page.getByText("This recurring series is no longer available.")).toBeVisible();
    await expect(page.getByRole("button", { name: /create series/i })).toBeVisible(); // back on the list
  });

  test("occurrences: exact statuses render, pagination never fetches every page at once, a post_id click-through works, skip eligibility is respected, skip refetches rather than fabricating a status", async ({ page }) => {
    const { mock, errors } = await start(page);
    mock.seedSeries({ id: "series-occ", gmb_location_id: "loc-1" });
    mock.seedPost({ id: "post-from-occ", gmb_location_id: "loc-1", title: "Generated from a series" });
    mock.seedOccurrence({ id: "occ-published", series_id: "series-occ", occurrence_date: "2026-09-20", status: "PUBLISHED", post_id: "post-from-occ" });
    mock.seedOccurrence({ id: "occ-open", series_id: "series-occ", occurrence_date: "2026-09-21", status: "AWAITING_APPROVAL" });
    for (let i = 0; i < 25; i++) {
      mock.seedOccurrence({ id: `occ-fill-${i}`, series_id: "series-occ", occurrence_date: `2026-08-${String(i + 1).padStart(2, "0")}`, status: "MISSED" });
    }
    await page.goto(SERIES("loc-1", "series-occ"));

    const region = page.getByRole("region", { name: /occurrence history/i });
    await expect(region.getByText("Published")).toBeVisible();
    await expect(region.getByText("Awaiting approval")).toBeVisible();
    await expect(region.getByText("Missed").first()).toBeVisible();

    // Pagination: 27 occurrences over 20/page → 2 pages, and only the requested page is ever fetched.
    const nav = region.getByRole("navigation", { name: /occurrence history pagination/i });
    await expect(nav).toContainText("Page 1 of 2 · 27 occurrences");
    await nav.getByRole("button", { name: /^next$/i }).click();
    await expect(nav).toContainText("Page 2 of 2");
    expect(mock.count(/GET \/gmb\/post-series\/series-occ\/occurrences/)).toBe(2); // one request per page turn, nothing eager

    await nav.getByRole("button", { name: /^previous$/i }).click();
    await expect(nav).toContainText("Page 1 of 2");

    // post_id click-through — never a per-occurrence post fetch.
    const postsFetchedBefore = mock.count(/GET \/gmb\/posts\/post-from-occ/);
    await region.getByRole("link", { name: /view post/i }).click();
    await expect(page.getByRole("heading", { name: "Generated from a series" })).toBeVisible();
    expect(mock.count(/GET \/gmb\/posts\/post-from-occ/)).toBe(postsFetchedBefore + 1); // exactly the click-through's own fetch

    // Skip: only the still-open occurrence offers it; a terminal one (PUBLISHED/MISSED) never does.
    await page.goto(SERIES("loc-1", "series-occ"));
    const openRow = page.getByRole("row").filter({ hasText: "2026-09-21" });
    const publishedRow = page.getByRole("row").filter({ hasText: "2026-09-20" });
    await expect(openRow.getByRole("button", { name: /^skip$/i })).toBeVisible();
    await expect(publishedRow.getByRole("button", { name: /^skip$/i })).toHaveCount(0);

    const occGetsBefore = mock.count(/GET \/gmb\/post-series\/series-occ\/occurrences/);
    await openRow.getByRole("button", { name: /^skip$/i }).click();
    await expect(openRow.getByText("Skipped")).toBeVisible();
    expect(mock.count(/GET \/gmb\/post-series\/series-occ\/occurrences/)).toBe(occGetsBefore + 1); // a plain re-GET, never a client-fabricated status
    expect(errors).toEqual([]);
  });

  test("a 409 skip (already published) surfaces the message and does not change the row", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedSeries({ id: "series-skip409", gmb_location_id: "loc-1" });
    mock.seedOccurrence({ id: "occ-skip409", series_id: "series-skip409", occurrence_date: "2026-09-21", status: "AWAITING_APPROVAL" });
    await page.goto(SERIES("loc-1", "series-skip409"));
    await page.route("**/api/v1/gmb/post-series/series-skip409/occurrences/occ-skip409/skip", (route) =>
      route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "This occurrence has already been published",
          data: null,
          errors: [{ code: "CONFLICT", message: "This occurrence has already been published" }],
          metadata: { request_id: "r", page: null, page_size: null, total: null },
        }),
      }),
    );
    await btn(page, "Skip").click();
    await expect(alerts(page)).toContainText(/already been published/i);
    await expect(page.getByText("Awaiting approval")).toBeVisible(); // row unchanged
  });
});

/* ============================= G2. GMB-I3-PHASE-4: approve() state enforcement (backend contract) */
// The frontend already hides the Approve control outside GENERATED/EDITED (proven at the unit level —
// `post-workflow-actions.test.tsx`/`reply-workflow-actions.test.tsx`), so there is no DOM element to click
// that would exercise a rejected approve. These tests go DIRECTLY through the installed mock's own HTTP
// surface (the same `GmbOwnerMock` → `GmbBackendModel` route every UI-driven test already uses — nothing
// manually intercepted here) to prove the BACKEND CONTRACT itself, independent of any frontend button
// state: a stale client or a direct API caller gets the exact same 409 a fresh client would.
test.describe("G2. approve() state enforcement", () => {
  const approvePost = (page: Page, postId: string) =>
    page.evaluate(async (id) => {
      const r = await fetch(`/api/v1/gmb/posts/${id}/approve`, { method: "POST", headers: { Authorization: "Bearer e2e-refresh" } });
      return { status: r.status, body: await r.json() };
    }, postId);
  const publishPost = (page: Page, postId: string) =>
    page.evaluate(async (id) => {
      const r = await fetch(`/api/v1/gmb/posts/${id}/publish`, { method: "POST", headers: { Authorization: "Bearer e2e-refresh" } });
      return { status: r.status, body: await r.json() };
    }, postId);
  const approveReply = (page: Page, reviewId: string) =>
    page.evaluate(async (id) => {
      const r = await fetch(`/api/v1/gmb/reviews/${id}/reply/approve`, { method: "POST", headers: { Authorization: "Bearer e2e-refresh" } });
      return { status: r.status, body: await r.json() };
    }, reviewId);

  test("1. POST PUBLISH_UNKNOWN → approve → 409, state untouched", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "PUBLISH_UNKNOWN" });
    await page.goto(WS);

    const res = await approvePost(page, "p1");

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(
      "This post's previous publish outcome could not be confirmed and requires manual verification (check Google Business Profile directly) before it can be edited and republished — it cannot be retried automatically",
    );
    expect(mock.posts.find((p) => p.id === "p1")?.workflow_status).toBe("PUBLISH_UNKNOWN");
  });

  test("2. POST PUBLISH_UNKNOWN → approve (409) → publish is STILL 409 — the rejected approve never advanced the state machine", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "PUBLISH_UNKNOWN" });
    await page.goto(WS);

    const approveRes = await approvePost(page, "p1");
    expect(approveRes.status).toBe(409);

    const publishRes = await publishPost(page, "p1");
    expect(publishRes.status).toBe(409);
    expect(publishRes.body.message).toContain("manual verification");
    expect(mock.posts.find((p) => p.id === "p1")?.workflow_status).toBe("PUBLISH_UNKNOWN");
    expect(mock.count(/POST \/gmb\/posts\/p1\/publish/)).toBe(1); // the one rejected call, never a Google create
  });

  test("3. POST PUBLISHED → approve → 409, state untouched", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "PUBLISHED", approved_body: "Already live." });
    await page.goto(WS);

    const res = await approvePost(page, "p1");

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("This post has already been approved. Edit it to approve a new version.");
    expect(mock.posts.find((p) => p.id === "p1")?.workflow_status).toBe("PUBLISHED");
  });

  test("4. REPLY CONFLICT → approve → 409 with the conflict-specific message, state untouched", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedReply("rev-1", { workflow_status: "CONFLICT", publish_error: "Google already has a different reply for this review" });
    await page.goto(WS);

    const res = await approveReply(page, "rev-1");

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Google already has a different reply for this review. Edit and re-approve to publish a new one.");
    expect(mock.replies["rev-1"].workflow_status).toBe("CONFLICT");
  });

  test("5. REPLY PUBLISHED → approve → 409, state untouched", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedReply("rev-1", { workflow_status: "PUBLISHED", published_text: "Thanks so much!" });
    await page.goto(WS);

    const res = await approveReply(page, "rev-1");

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("This reply has already been approved. Edit it to approve a new version.");
    expect(mock.replies["rev-1"].workflow_status).toBe("PUBLISHED");
  });

  test("6. legitimate: POST GENERATED → approve still succeeds", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "GENERATED" });
    await page.goto(WS);

    const res = await approvePost(page, "p1");

    expect(res.status).toBe(200);
    expect(res.body.data.workflow_status).toBe("APPROVED");
    expect(mock.posts.find((p) => p.id === "p1")?.workflow_status).toBe("APPROVED");
  });

  test("7. legitimate: REPLY EDITED → approve still succeeds", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedReply("rev-1", { workflow_status: "EDITED", reply_text: "An edited reply." });
    await page.goto(WS);

    const res = await approveReply(page, "rev-1");

    expect(res.status).toBe(200);
    expect(res.body.data.reply.workflow_status).toBe("APPROVED");
    expect(mock.replies["rev-1"].workflow_status).toBe("APPROVED");
  });

  test("stale-client: a second tab that never saw the publish still gets rejected by the backend, not by anything client-side", async ({ page, context }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Ready to publish." });
    mock.queuePostOutcome("p1", "unknown");
    await page.goto(POST("loc-1", "p1"));
    await btn(page, "Publish to Google").click(); // Tab A: publishes — the outcome is ambiguous -> PUBLISH_UNKNOWN
    await expect(page.getByText(/couldn.t confirm whether this post was created/i)).toBeVisible();

    // Tab B: a second page in the SAME browser context — `mock.install` must be registered on it
    // explicitly too (Playwright route interception is per-page, not per-context; the underlying `mock`
    // object and its state ARE shared, same as two real tabs hitting the same real backend). Opened
    // before Tab A's publish and never reloaded, its own React state still believes the post is
    // APPROVED; it sends approve() directly (bypassing its own stale UI, which would have hidden the
    // button anyway) and must be rejected based on the backend's CURRENT persisted state, not Tab B's.
    const tabB = await context.newPage();
    await mock.install(tabB);
    await tabB.goto(POST("loc-1", "p1"));
    const staleApprove = await tabB.evaluate(async () => {
      const r = await fetch("/api/v1/gmb/posts/p1/approve", { method: "POST", headers: { Authorization: "Bearer e2e-refresh" } });
      return { status: r.status, body: await r.json() };
    });

    expect(staleApprove.status).toBe(409);
    expect(mock.posts.find((p) => p.id === "p1")?.workflow_status).toBe("PUBLISH_UNKNOWN");
    await tabB.close();
  });
});

/* ====================================================== H. deep links (bookmarkable) */

test.describe("deep links", () => {
  test.slow();

  test("…/locations/{l}/reviews/{r} opens that review with ONE discovery call, and nothing is stored", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1, { comment: "Deep-linked review" });
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/reviews/rev-1");
    await expect(page.getByText("Deep-linked review")).toBeVisible();
    await expect(page).toHaveURL(/\/gmb\?account=acc-1&section=reviews&location=loc-1&review=rev-1/);
    await page.waitForTimeout(1500);
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1); // no repeated live discovery, no polling
    expect(await page.evaluate(() => JSON.stringify(Object.keys(localStorage)))).not.toContain("rev-1");
  });

  test("…/locations/{l}/posts/{p} opens that post; …/posts and …/reviews open the lists; …/locations/{l} opens the detail", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", title: "Deep-linked post", body: "Deep-linked post body text." });
    mock.seedReviews("loc-1", 1);

    await page.goto("/gmb/accounts/acc-1/locations/loc-1/posts/p1");
    await expect(page.getByText("Deep-linked post body text.")).toBeVisible();
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/posts");
    await expect(page.getByRole("link", { name: /deep-linked post/i })).toBeVisible();
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/reviews");
    await expect(page.getByRole("link", { name: /reviewer 1/i })).toBeVisible();
    await page.goto("/gmb/accounts/acc-1/locations/loc-1");
    await expect(page.getByRole("region", { name: /google profile/i })).toBeVisible();
    await page.goto("/gmb/accounts/acc-1");
    await expect(page.getByRole("heading", { name: "Locations" })).toBeVisible();
  });

  test("…/locations/{l}/post-series/{s} opens that series (with its account/location preserved); …/post-series opens the list; a refresh and back/forward keep working", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedSeries({ id: "series-deep", gmb_location_id: "loc-1", local_time: "09:00" });

    const seriesHeading = page.getByRole("heading", { name: /every day at 09:00/i });

    await page.goto("/gmb/accounts/acc-1/locations/loc-1/post-series/series-deep");
    await expect(page).toHaveURL(/\/gmb\?account=acc-1&section=post-series&location=loc-1&series=series-deep/);
    await expect(seriesHeading).toBeVisible();

    await page.reload(); // a direct refresh on the resolved URL keeps working, not just the initial redirect
    await expect(seriesHeading).toBeVisible();

    await page.goto("/gmb/accounts/acc-1/locations/loc-1/post-series");
    await expect(page.getByRole("listitem")).toContainText(/every day at 09:00/i);

    await page.goBack();
    await expect(page).toHaveURL(/series=series-deep/);
    await expect(seriesHeading).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/section=post-series/);
    expect(page.url()).not.toMatch(/series=series-deep/);
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBeGreaterThan(0); // sanity: discovery actually ran, not a blank shell
  });

  test("a crafted id cannot smuggle a different section into the redirect", async ({ page }) => {
    await start(page);
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/reviews/x%26section%3Dposts");
    await expect(page).toHaveURL(/section=reviews/);
    expect(page.url()).not.toMatch(/section=posts/);
  });

  test("a stale deep link (review, post or series) falls back to the list instead of an error", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1);
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", title: "Real post" });
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/reviews/gone");
    await expect(page.getByText("This review is no longer available.")).toBeVisible();
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/posts/gone");
    await expect(page.getByText("This post is no longer available.")).toBeVisible();
    await page.goto("/gmb/accounts/acc-1/locations/loc-1/post-series/gone");
    await expect(page.getByText("This recurring series is no longer available.")).toBeVisible();
  });
});

/* =========================================================== I. refresh / navigation */

test.describe("navigation and URL state", () => {
  test.slow();

  test("section switching, reload keeps the state, and no section change re-runs live discovery", async ({ page }) => {
    const { mock } = await start(page);
    await page.goto(WS);
    await btn(page, "Reviews", true).click();
    await page.waitForURL(/section=reviews/);
    await btn(page, "Posts", true).click();
    await page.waitForURL(/section=posts/);
    await btn(page, "Connection", true).click();
    await page.waitForURL(/section=connection/);
    await expect(page.getByText("Connected Google accounts")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Connected Google accounts")).toBeVisible();
    await btn(page, "Locations", true).click();
    await expect(page.getByText("Acme Coffee").first()).toBeVisible();
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(2); // one per page load — never per tab switch
  });

  test("location switching through the header switcher: reviews follow the active location, tab changes keep it, and it survives a reload", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-2", 1, { reviewer_display_name: "Bakery Reviewer" });
    mock.seedReviews("loc-3", 1, { reviewer_display_name: "Roasters Reviewer" });
    // No ?location=: the first enabled, non-expired location (Acme Bakery) opens directly — no picker.
    await page.goto("/gmb?account=acc-1&section=reviews");
    await expect(page.getByText("Bakery Reviewer")).toBeVisible();
    await expect(page.getByText(/choose a location/i)).toHaveCount(0);
    await expect(page).toHaveURL(/location=loc-2/);

    await switcher(page).click();
    await page.getByRole("list", { name: "Locations" }).getByRole("button", { name: /acme roasters/i }).click();
    await expect(page.getByText("Roasters Reviewer")).toBeVisible();
    await expect(page.getByText("Bakery Reviewer")).toHaveCount(0);
    await expect(page).toHaveURL(/location=loc-3/);
    await expect(switcher(page)).toContainText("Acme Roasters");

    await btn(page, "Posts", true).click(); // a tab change keeps the location
    await expect(page).toHaveURL(/section=posts/);
    await expect(page).toHaveURL(/location=loc-3/);

    await page.goto("/gmb?account=acc-1&section=reviews"); // a bare bookmark restores the last-used location
    await expect(page.getByText("Roasters Reviewer")).toBeVisible();
    await expect(page).toHaveURL(/location=loc-3/);
    expect(await page.evaluate(() => localStorage.getItem("sendlo_gmb_active_location_acc-1"))).toBe("loc-3");
    // …and nothing but that id is remembered
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sendlo_gmb")))).toEqual(["sendlo_gmb_active_location_acc-1"]);
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(2); // one per page load — switching never re-discovers
  });

  test("account switching: a second connected account has its own locations", async ({ page }) => {
    const { mock } = await start(page);
    mock.accounts.push({ id: "acc-2", google_user_id: "g2", email: "other@acme.example", connected: true, token_expires_at: null, created_at: "2026-09-02T00:00:00+00:00" });
    mock.addLocation({ id: "loc-x", gmb_account_id: "acc-2", display_name: "Other Account Cafe", is_verified: true });
    await page.goto(WS);
    await expect(page.getByText("Acme Coffee").first()).toBeVisible();
    await page.getByRole("button", { name: /owner@acme\.example/ }).first().click();
    await page.getByRole("link", { name: /other@acme\.example/ }).click();
    await expect(page.getByText("Other Account Cafe").first()).toBeVisible();
    await expect(page.getByText("Acme Coffee")).toHaveCount(0);
    await expect(page).toHaveURL(/account=acc-2/);
  });

  test("disconnect (with confirmation) leaves the account listed as disconnected with a Reconnect action", async ({ page }) => {
    const { mock, errors } = await start(page);
    // The real backend's disconnect is BODYLESS (`data: null`, message only). A route registered after the mock's
    // wins, so this one test answers exactly like the real service — the mock itself is left untouched.
    await page.route("**/api/v1/gmb/accounts/acc-1/disconnect", async (route) => {
      mock.accounts[0].connected = false;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Google account disconnected",
          data: null,
          errors: [],
          metadata: { request_id: "req-e2e", page: null, page_size: null, total: null },
        }),
      });
    });
    await page.goto("/gmb?account=acc-1&section=connection");
    await expect(btn(page, "Disconnect owner@acme.example")).toBeVisible();
    // The connected account is discovered once, on load (the header needs its active location). Wait for that
    // request to have happened, so what is counted below can only be what the DISCONNECT causes.
    await expect.poll(() => mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1);
    const discoveriesBeforeDisconnect = mock.count(/GET \/gmb\/accounts\/acc-1\/locations/);
    await btn(page, "Disconnect owner@acme.example").click();
    await page.getByRole("alertdialog").getByRole("button", { name: /^disconnect$/i }).click();
    await expect(btn(page, "Reconnect owner@acme.example")).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0); // closed on success, not stuck open on an error
    await expect(alerts(page)).toHaveCount(0); // no raw error after a successful disconnect
    expect(errors).toEqual([]); // and no uncaught page error
    expect(mock.accounts[0].connected).toBe(false);
    await btn(page, "Locations", true).click();
    await expect(page.getByText("This Google account is disconnected")).toBeVisible();
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(discoveriesBeforeDisconnect); // …and a disconnected account is never discovered again
  });
});

/* ===================================== responsive: no horizontal overflow on GMB pages */

test.describe("responsive", () => {
  const SERIES = (loc: string, series: string) => `${LOC(loc, "post-series")}&series=${series}`;

  test("no horizontal page scroll on the main GMB screens (desktop and mobile projects)", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 3, { comment: "A fairly long review comment that should wrap nicely on narrow screens without pushing the page wider than the viewport." });
    mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "PUBLISH_UNKNOWN", approved_body: "Approved body text here.", title: "A rather long post title that has to wrap on a phone" });
    mock.seedSeries({ id: "series-1", gmb_location_id: "loc-1", frequency_unit: "WEEK", interval: 1, weekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"], time_zone: "America/New_York" });
    for (let i = 0; i < 25; i++) mock.seedOccurrence({ id: `occ-${i}`, series_id: "series-1", occurrence_date: `2026-08-${String(i + 1).padStart(2, "0")}`, status: "MISSED" });
    const urls = [
      WS,
      LOC("loc-1"),
      LOC("loc-4"),
      LOC("loc-1", "reviews"),
      REVIEW("loc-1", "rev-1"),
      LOC("loc-1", "posts"),
      POST("loc-1", "p1"),
      "/gmb?account=acc-1&section=connection",
      // GMB-10H-5: the recurring-series list, and its detail page — every weekday selected (worst case
      // for the weekday-badge row) and enough occurrences to force the paginated, horizontally-scrollable
      // table (worst case for the occurrence history).
      LOC("loc-1", "post-series"),
      SERIES("loc-1", "series-1"),
    ];
    for (const url of urls) {
      await page.goto(url);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${url}`).toBeLessThanOrEqual(1);
    }
  });

  test("the schedule dialog and the series form dialog fit narrow screens and never force page overflow", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedPost({ id: "post-narrow", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
    await page.setViewportSize({ width: 375, height: 700 });

    await page.goto(POST("loc-1", "post-narrow"));
    await btn(page, "Schedule for later").click();
    const scheduleDialog = page.getByRole("dialog", { name: /schedule this post/i });
    await expect(scheduleDialog).toBeVisible();
    let box = (await scheduleDialog.boundingBox())!;
    expect(box.x, "schedule dialog starts inside the viewport").toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "schedule dialog ends inside the viewport").toBeLessThanOrEqual(375 + 1);
    let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "page overflow with the schedule dialog open").toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");

    await page.goto(LOC("loc-1", "post-series"));
    await btn(page, "Create series").click();
    const seriesDialog = page.getByRole("dialog", { name: /create a recurring series/i });
    await expect(seriesDialog).toBeVisible();
    await seriesDialog.getByRole("radio", { name: "Weekly on selected days" }).click(); // the widest recurrence sub-form: 7 weekday toggles
    box = (await seriesDialog.boundingBox())!;
    expect(box.x, "series dialog starts inside the viewport").toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "series dialog ends inside the viewport").toBeLessThanOrEqual(375 + 1);
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "page overflow with the series form open on WEEKLY").toBeLessThanOrEqual(1);
  });
});

/* ============================================================ keyboard + focus behaviour */

test.describe("keyboard and focus", () => {
  test.slow();

  test("the reset-to-defaults dialog traps focus, closes on Escape, and returns focus to the trigger", async ({ page }) => {
    await start(page);
    await page.goto(LOC("loc-1"));
    const auto = page.getByRole("region", { name: /review reply automation/i });
    await auto.getByLabel(/^minimum rating/i).fill("2");
    await auto.getByRole("button", { name: /save automation settings/i }).click();
    await expect(auto.getByText(/automation settings saved/i)).toBeVisible();
    await auto.getByLabel(/^minimum rating/i).fill("3");
    const save = auto.getByRole("button", { name: /save automation settings/i });
    await save.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    // focus moves into the dialog, and Tab / Shift+Tab can never leave it (the primitive briefly parks focus
    // on an internal sentinel before redirecting, so assert the SETTLED state rather than a single instant)
    await expect(dialog.getByRole("button", { name: /cancel/i })).toBeFocused();
    const insideDialog = () => dialog.evaluate((d) => d.contains(document.activeElement));
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      await expect.poll(insideDialog).toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    await expect.poll(insideDialog).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(save).toBeFocused();
  });

  test("the reply workflow is fully operable from the keyboard, with a visible focus indicator", async ({ page }) => {
    const s = await start(page);
    s.mock.seedReviews("loc-1", 1);
    await page.goto(REVIEW("loc-1", "rev-1"));
    const generate = btn(page, "Generate AI reply");
    await generate.focus();
    // the focused control shows a focus ring (box-shadow) or outline — not just a colour change
    const indicator = await generate.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { shadow: cs.boxShadow, outline: cs.outlineStyle, width: cs.outlineWidth };
    });
    expect(indicator.shadow !== "none" || (indicator.outline !== "none" && indicator.width !== "0px")).toBe(true);
    await page.keyboard.press("Enter");
    const approve = btn(page, "Approve reply");
    await expect(approve).toBeVisible();
    await approve.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/approved — ready to publish/i)).toBeVisible();
    await btn(page, "Publish to Google").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/published to google/i)).toBeVisible();
  });

  test("the editor moves focus into the reply text box and validation errors are announced", async ({ page }) => {
    const s = await start(page);
    s.mock.seedReviews("loc-1", 1);
    await page.goto(REVIEW("loc-1", "rev-1"));
    await btn(page, "Generate AI reply").click();
    await btn(page, "Edit reply").click();
    await expect(page.getByLabel(/reply text/i)).toBeFocused();
    await page.getByLabel(/reply text/i).fill("");
    await btn(page, "Save edit").click();
    await expect(page.getByRole("alert").filter({ hasText: /write a reply before saving/i })).toBeVisible();
  });
});

/* ================================================================ location switcher */

test.describe("location switcher", () => {
  test.slow();

  test("two or more locations: a compact header trigger opens a searchable list of ALL of them, with the active one checked and unusable ones marked", async ({ page }) => {
    const { mock, errors } = await start(page);
    mock.seedReviews("loc-2", 1, { reviewer_display_name: "Bakery Reviewer" });
    await page.goto("/gmb?account=acc-1&section=reviews");
    await expect(page.getByText("Bakery Reviewer")).toBeVisible();

    await expect(switcher(page)).toContainText("Acme Bakery");
    await expect(switcher(page)).toContainText("9 Oak Ave, Springfield");
    await switcher(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Switch location")).toBeVisible();
    const rows = dialog.getByRole("list", { name: "Locations" }).getByRole("button");
    await expect(rows).toHaveCount(4); // enabled, not enabled and expired locations are all listed
    await expect(rows.filter({ hasText: "Acme Bakery" })).toHaveAttribute("aria-current", "true");
    await expect(rows.filter({ hasText: "Acme Coffee" })).toContainText("Not enabled");
    await expect(rows.filter({ hasText: "Location profile expired" })).toContainText("Profile expired");

    await dialog.getByRole("searchbox", { name: "Search locations" }).fill("main st");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Acme Coffee");
    await dialog.getByRole("searchbox", { name: "Search locations" }).fill("zzz");
    await expect(dialog.getByText("No locations match your search.")).toBeVisible();

    await dialog.getByRole("searchbox", { name: "Search locations" }).fill("");
    await rows.filter({ hasText: "Acme Coffee" }).click();
    await expect(dialog).toHaveCount(0); // closes on select
    await expect(page).toHaveURL(/location=loc-1/);
    await expect(page.getByText("Bakery Reviewer")).toHaveCount(0);
    await expect(switcher(page)).toContainText("Acme Coffee");
    expect(mock.count(/GET \/gmb\/accounts\/acc-1\/locations/)).toBe(1); // searching and switching never re-run live discovery
    expect(errors).toEqual([]);
  });

  test("one location: selected automatically, no switcher and no picker — just a quiet identity — and Reviews / Posts open directly", async ({ page }) => {
    const { mock, errors } = await start(page, { noLocations: true });
    mock.addLocation({ id: "only-1", display_name: "Skyra Unisex Salon", address: "Sector 17, Vashi, Navi Mumbai", is_verified: true, enabled: true, profile_sync_status: "OK" });
    mock.seedReviews("only-1", 1, { reviewer_display_name: "Salon Reviewer" });
    await page.goto("/gmb?account=acc-1&section=reviews");

    await expect(page.getByText("Salon Reviewer")).toBeVisible();
    await expect(page).toHaveURL(/location=only-1/);
    await expect(page.getByRole("group", { name: "Active location: Skyra Unisex Salon" })).toContainText("Sector 17, Vashi, Navi Mumbai");
    await expect(switcher(page)).toHaveCount(0);
    await expect(page.getByText(/choose a location/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /all locations/i })).toHaveCount(0);

    await btn(page, "Posts", true).click();
    await expect(page.getByRole("button", { name: /generate post/i })).toBeVisible();
    await expect(page).toHaveURL(/location=only-1/);
    expect(errors).toEqual([]);
  });

  test("no locations at all: the setup state, no switcher, and no invented ?location=", async ({ page }) => {
    await start(page, { noLocations: true });
    await page.goto("/gmb?account=acc-1&section=reviews");
    await expect(page.getByText("No locations yet")).toBeVisible();
    await expect(switcher(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/location=/);
  });

  test("a remembered location that no longer exists falls back to the default and is cleaned up", async ({ page }) => {
    await start(page);
    await page.addInitScript(() => localStorage.setItem("sendlo_gmb_active_location_acc-1", "deleted-on-google"));
    await page.goto("/gmb?account=acc-1&section=reviews");
    await expect(page).toHaveURL(/location=loc-2/); // the first enabled, non-expired location
    await expect(switcher(page)).toContainText("Acme Bakery");
    expect(await page.evaluate(() => localStorage.getItem("sendlo_gmb_active_location_acc-1"))).toBe("loc-2");
  });

  test("a second Google account resolves its OWN location — the first account's choice is never carried over", async ({ page }) => {
    const { mock } = await start(page);
    mock.accounts.push({ id: "acc-2", google_user_id: "g2", email: "other@acme.example", connected: true, token_expires_at: null, created_at: "2026-09-02T00:00:00+00:00" });
    mock.addLocation({ id: "loc-x", gmb_account_id: "acc-2", display_name: "Other Account Cafe", address: "5 Elm St", is_verified: true, enabled: true, profile_sync_status: "OK" });
    mock.seedReviews("loc-x", 1, { reviewer_display_name: "Other Reviewer" });
    await page.goto(LOC("loc-3", "reviews")); // account 1, a non-default location
    await expect(page).toHaveURL(/location=loc-3/);

    await page.getByRole("button", { name: /owner@acme\.example/ }).first().click();
    await page.getByRole("link", { name: /other@acme\.example/ }).click();
    await expect(page.getByText("Other Reviewer")).toBeVisible();
    await expect(page).toHaveURL(/account=acc-2/);
    await expect(page).toHaveURL(/location=loc-x/);
    await expect(page).not.toHaveURL(/loc-3/);
    expect(await page.evaluate(() => localStorage.getItem("sendlo_gmb_active_location_acc-1"))).toBe("loc-3");
  });

  test("hand-edited URL: a review or post of ANOTHER location is not shown under the selected one", async ({ page }) => {
    const { mock } = await start(page);
    mock.seedReviews("loc-1", 1, { id: "rev-a", reviewer_display_name: "Coffee Only Reviewer" });
    mock.seedPost({ id: "post-a", gmb_location_id: "loc-1", title: "Coffee only post", workflow_status: "GENERATED" });
    await page.goto(`${LOC("loc-2", "reviews")}&review=rev-a`);
    await expect(page.getByText("This review is no longer available.")).toBeVisible();
    await expect(page.getByText("Coffee Only Reviewer")).toHaveCount(0);
    expect(mock.count(/\/reviews\/rev-a\/reply/)).toBe(0);
    await page.goto(`${LOC("loc-2", "posts")}&post=post-a`);
    await expect(page.getByText("This post is no longer available.")).toBeVisible();
    await expect(page.getByText("Coffee only post")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /approve post|publish/i })).toHaveCount(0);
  });

  test("keyboard: the trigger opens with Enter, the search box takes typing, Enter picks a row, and Escape closes and returns focus", async ({ page }) => {
    await start(page);
    await page.goto("/gmb?account=acc-1&section=reviews");
    await expect(switcher(page)).toBeVisible();

    await switcher(page).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(switcher(page)).toBeFocused();

    await page.keyboard.press("Enter");
    await dialog.getByRole("searchbox", { name: "Search locations" }).focus();
    await page.keyboard.type("roasters");
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("list", { name: "Locations" }).getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/location=loc-3/);
  });

  for (const viewport of [
    { name: "mobile", width: 375, height: 667 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1280, height: 800 },
  ]) {
    test(`${viewport.name} (${viewport.width}px): the header, popover and search fit the screen and stay usable`, async ({ page }) => {
      await start(page);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/gmb?account=acc-1&section=reviews");
      await expect(switcher(page)).toBeVisible();

      const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await overflow(), "page overflow before opening").toBeLessThanOrEqual(1);

      await switcher(page).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      const box = (await dialog.boundingBox())!;
      expect(box.x, "popover starts inside the viewport").toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, "popover ends inside the viewport").toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height, "popover fits vertically").toBeLessThanOrEqual(viewport.height + 1);
      expect(await overflow(), "page overflow with the popover open").toBeLessThanOrEqual(1);

      const search = dialog.getByRole("searchbox", { name: "Search locations" });
      await search.fill("roasters");
      const rows = dialog.getByRole("list", { name: "Locations" }).getByRole("button");
      await expect(rows).toHaveCount(1);
      const rowBox = (await rows.first().boundingBox())!;
      expect(rowBox.height, "row is a comfortable touch target").toBeGreaterThanOrEqual(36);
      await rows.first().click();
      await expect(page).toHaveURL(/location=loc-3/);
      await expect(switcher(page)).toContainText("Acme Roasters");
      expect(await overflow(), "page overflow after switching").toBeLessThanOrEqual(1);
    });
  }
});

/* =================================================================== J. accessibility */

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`a11y — ${colorScheme} @a11y`, () => {
    test.use({ colorScheme });
    test.slow();

    test("connection empty state, callback failure, workspace, locations, expired location", async ({ page }) => {
      const empty = await start(page, { noAccounts: true });
      await page.goto("/gmb");
      await expect(page.getByText("Connect your Google Business Profile")).toBeVisible();
      await axeClean(page, "connection empty state");
      void empty;

      await page.goto("/gmb/callback?gmb=failed&reason=invalid_state");
      await expect(page.getByRole("heading", { name: /connection failed/i })).toBeVisible();
      await axeClean(page, "callback failure");
    });

    test("connected workspace: locations, expired location, connection", async ({ page }) => {
      await start(page);
      await page.goto(WS);
      await expect(page.getByText("Acme Coffee").first()).toBeVisible();
      await axeClean(page, "connected workspace / locations");
      await page.goto(LOC("loc-4"));
      await expect(page.getByText("Profile data needs refreshing").first()).toBeVisible();
      await axeClean(page, "expired location");
      await page.goto("/gmb?account=acc-1&section=connection");
      await expect(page.getByText("Connected Google accounts")).toBeVisible();
      await axeClean(page, "connection panel");
    });

    test("location switcher: closed and open", async ({ page }) => {
      const { mock } = await start(page);
      await page.goto("/gmb?account=acc-1&section=reviews");
      await expect(switcher(page)).toBeVisible();
      await axeClean(page, "switcher closed");
      await switcher(page).click();
      await expect(page.getByRole("dialog").getByRole("searchbox", { name: "Search locations" })).toBeVisible();
      await axeClean(page, "switcher open");
      void mock;
    });

    test("settings forms: context, automation, and the reset dialog", async ({ page }) => {
      await start(page);
      await page.goto(LOC("loc-2"));
      await expect(page.getByRole("region", { name: /business context/i }).getByLabel(/^business name/i)).toBeVisible();
      await axeClean(page, "context + automation forms");
      const auto = page.getByRole("region", { name: /review reply automation/i });
      await auto.getByLabel(/^minimum rating/i).fill("2");
      await auto.getByRole("button", { name: /save automation settings/i }).click();
      await expect(auto.getByText(/automation settings saved/i)).toBeVisible();
      await auto.getByLabel(/^minimum rating/i).fill("3");
      await auto.getByRole("button", { name: /save automation settings/i }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axeClean(page, "reset confirmation dialog");
    });

    test("reviews list, reply editor, PUBLISH_FAILED and CONFLICT", async ({ page }) => {
      const s = await start(page);
      s.mock.seedReviews("loc-1", 3, { google_reply_comment: null });
      s.mock.queueReplyOutcome("rev-1", "fail", "conflict");
      // GMB-9H/9I: a third row with a held-automation summary — proves the new list badges (workflow
      // status, origin, "Needs attention") are accessible, not just present.
      s.mock.seedReply("rev-3", { workflow_status: "APPROVED", origin: "AUTOMATION", approved_by: "AUTOMATION_RULE", hold_reason: "CONSENT_REVOKED" });
      await page.goto(LOC("loc-1", "reviews"));
      await expect(page.getByText("Reviewer 1")).toBeVisible();
      await expect(page.getByText("Needs attention")).toBeVisible();
      await axeClean(page, "reviews list");

      await page.goto(REVIEW("loc-1", "rev-3"));
      await expect(page.getByText(/couldn't publish this automatically/i)).toBeVisible();
      await axeClean(page, "reply held by automation notice");

      await page.goto(REVIEW("loc-1", "rev-1"));
      await btn(page, "Generate AI reply").click();
      await btn(page, "Edit reply").click();
      await expect(page.getByLabel(/reply text/i)).toBeVisible();
      await axeClean(page, "reply editor");
      await page.getByLabel(/reply text/i).fill("Hi!!");
      await btn(page, "Save edit").click();
      await expect(page.getByRole("alert").filter({ hasText: /at least 5 characters/i })).toBeVisible();
      await axeClean(page, "reply editor validation error");
      await page.getByLabel(/reply text/i).fill("Thanks so much for visiting us!");
      await btn(page, "Save edit").click();
      await btn(page, "Approve reply").click();
      await btn(page, "Publish to Google").click();
      await expect(btn(page, "Retry Publish")).toBeVisible();
      await axeClean(page, "reply PUBLISH_FAILED");
      await btn(page, "Retry Publish").click();
      await expect(page.getByText(/google already has a different reply for this review/i).first()).toBeVisible();
      await axeClean(page, "reply CONFLICT");
    });

    test("posts list, CTA editor, and PUBLISH_UNKNOWN", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedPost({ id: "p1", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here.", title: "Autumn" });
      mock.seedPost({ id: "p2", gmb_location_id: "loc-1", title: "Offer", post_type: "OFFER" });
      mock.queuePostOutcome("p1", "unknown");
      await page.goto(LOC("loc-1", "posts"));
      await expect(page.getByText("Autumn").first()).toBeVisible();
      await axeClean(page, "posts list");

      await btn(page, /generate post/i).click();
      await page.getByLabel(/^post type/i).selectOption("OFFER");
      await axeClean(page, "post generation form (OFFER)");

      await page.goto(POST("loc-1", "p1"));
      await btn(page, "Edit post").click();
      await page.getByLabel(/^button type/i).selectOption("BOOK");
      await btn(page, "Save edit").click();
      await expect(page.getByText(/enter the link this button should open/i)).toBeVisible();
      await axeClean(page, "CTA editor with a validation error");
      await btn(page, "Cancel").click();

      await btn(page, "Publish to Google").click();
      await expect(page.getByRole("alert").filter({ hasText: /couldn.t confirm whether this post was created/i })).toBeVisible();
      await axeClean(page, "PUBLISH_UNKNOWN");

      await page.goto(POST("loc-1", "p2"));
      await expect(page.getByRole("note")).toBeVisible();
      await axeClean(page, "OFFER post (no publish)");
    });

    test("logo manager: not configured, configured, and the remove confirmation", async ({ page }) => {
      await start(page);
      await page.goto(LOC("loc-1"));
      const logo = page.getByRole("region", { name: "Logo" });
      await expect(logo.getByText("No logo set")).toBeVisible();
      await axeClean(page, "logo: not configured");

      await logo.getByLabel("Upload logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) });
      await expect(logo.getByText("Logo configured")).toBeVisible();
      await axeClean(page, "logo: configured");

      await logo.getByRole("button", { name: "Remove" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axeClean(page, "logo: remove confirmation");
    });

    test("one-time schedule dialog: create form, timezone combobox open, filled, and the cancel confirmation", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedPost({ id: "post-a11y-sched", gmb_location_id: "loc-1", workflow_status: "APPROVED", approved_body: "Approved body text here." });
      await page.goto(POST("loc-1", "post-a11y-sched"));
      await btn(page, "Schedule for later").click();
      const dialog = page.getByRole("dialog", { name: /schedule this post/i });
      await expect(dialog).toBeVisible();
      await axeClean(page, "schedule dialog: empty");

      await dialog.getByRole("button", { name: /schedule timezone/i }).click();
      await expect(page.getByRole("combobox", { name: /search timezones/i })).toBeVisible();
      await axeClean(page, "schedule dialog: timezone combobox open");
      await page.getByRole("combobox", { name: /search timezones/i }).fill("New York");
      await page.getByRole("option", { name: /america\/new york/i }).click();

      const d = new Date();
      d.setDate(d.getDate() + 10);
      await dialog.getByLabel(/^date$/i).fill(d.toISOString().slice(0, 10));
      await dialog.getByLabel(/^time$/i).fill("09:00");
      await axeClean(page, "schedule dialog: filled");
      await dialog.getByRole("button", { name: /^schedule$/i }).click();
      await expect(page.getByText("Scheduled")).toBeVisible();
      await axeClean(page, "schedule created");

      await btn(page, "Cancel schedule").click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axeClean(page, "schedule cancel confirmation");
    });

    test("deep audit: start screen, AUDIT-2 results, the data-table view and an expanded finding", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedAudit(AUDIT, AUDIT_FINDINGS);
      await page.goto(LOC("loc-1", "audit"));
      await expect(page.getByRole("heading", { name: "GMB Deep Audit" })).toBeVisible();
      await axeClean(page, "deep audit: start");

      await page.goto(`${LOC("loc-1", "audit")}&audit=aud-e2e`);
      // GMB-AUDIT-UX-2: health, fix these first, area map, next step, all findings; detail sections open on demand.
      await expect(page.getByRole("region", { name: "Your profile health", exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Area by area", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Areas" })).toBeVisible();
      await axeClean(page, "deep audit: results");

      const perf = page.getByRole("region", { name: "Customer actions on Google", exact: true });
      await perf.getByText("Customer actions on Google", { exact: true }).click(); // the disclosure's title opens it
      await perf.getByRole("button", { name: "Show data table" }).click();
      await expect(page.getByRole("table", { name: "Weekly performance" })).toBeVisible();
      await page.getByText("How recent your latest post is", { exact: true }).last().click();
      await expect(page.getByText("Post something new, and keep posting on a regular schedule.").last()).toBeVisible();
      await axeClean(page, "deep audit: data table + expanded finding");
    });

    test("deep audit (GMB-AUDIT-3.2): score-capping risk first, who-acts chips, deterministic labels, no overflow at 320px", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedAudit(AUDIT32, AUDIT32_FINDINGS);
      await page.goto(`${LOC("loc-1", "audit")}&audit=aud-e2e-32`);
      const priorities = page.getByRole("region", { name: "Fix these first", exact: true });
      await expect(priorities.getByText(/Caps your health score/)).toBeVisible();
      const first = priorities.getByRole("listitem").first();
      // UX-2.1: a backend-inserted risk card uses the approved copy of its check.
      await expect(first).toContainText("Have you reviewed the changes Google made to your profile?");
      await expect(first.getByText("You do this yourself (outside Sendlo)")).toBeVisible();
      await expect(first.getByText("From audit checks", { exact: true })).toBeVisible();
      await expect(priorities.getByRole("listitem").nth(1).getByText("Sendlo can help")).toBeVisible();
      const health = page.getByRole("region", { name: "Your profile health", exact: true });
      await expect(health.getByText(/Your score can't go above 70 until this is fixed/)).toBeVisible();
      await expect(health.getByText(/It's step 1 below\./)).toBeVisible();
      await axeClean(page, "deep audit 3.2: risk-first + labels");

      // Disclosures open by keyboard: the 30-day plan and the written analysis keep their labels.
      const steps = page.getByRole("region", { name: "Your next step", exact: true });
      await steps.getByText("See the full 30-day plan").focus();
      await page.keyboard.press("Enter");
      await expect(steps.getByText("From audit checks", { exact: true })).toHaveCount(1);
      await expect(steps.getByText(/Written by AI from this audit's findings/)).toBeVisible();
      const ai = page.getByRole("region", { name: /Written analysis/ });
      await ai.getByRole("heading", { name: /Written analysis/ }).click();
      await expect(ai.getByText(/Parts marked “From audit checks”/)).toBeVisible();
      await expect(ai.getByText("From audit checks", { exact: true })).toHaveCount(1); // the interpretation
      await page.getByText("How the score works").click();
      await axeClean(page, "deep audit UX: plan, analysis and score explainer open");

      // An area row opens that area's checks; a finding opens with Enter.
      await page.getByRole("button", { name: /^Posts: .* Show its checks$/ }).click();
      const findings = page.getByRole("region", { name: "All findings", exact: true });
      await expect(findings.getByRole("heading", { name: /^Posts/ })).toBeVisible();
      await findings.locator("summary", { hasText: "How recent your latest post is" }).focus();
      await page.keyboard.press("Enter");
      await expect(findings.getByText("Post something new, and keep posting on a regular schedule.")).toBeVisible();
      await axeClean(page, "deep audit UX: area opened in the findings list");

      // Charts re-measure asynchronously after a viewport change (ResizeObserver), so poll until layout settles
      // (bounded) instead of sampling the one frame mid-redraw. A real overflow never settles and still fails.
      await page.setViewportSize({ width: 320, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
          message: "deep audit report must not scroll horizontally at 320px",
          timeout: 5_000,
          intervals: [100, 200, 400],
        })
        .toBeLessThanOrEqual(1);
    });

    test("deep audit (GMB-AUDIT-4): history list, PDF download from history and from an open audit, no overflow at 320px", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedAudit(AUDIT, AUDIT_FINDINGS);
      mock.seedAudit(AUDIT32, AUDIT32_FINDINGS);
      await page.goto(LOC("loc-1", "audit"));
      const history = page.getByRole("region", { name: "Audit history" });
      await expect(history.getByRole("listitem")).toHaveCount(2);
      await expect(history.getByText(/72\/100 · Good/)).toBeVisible();
      await expect(history.getByText(/59\/100 .* score capped by a risk/)).toBeVisible();
      await axeClean(page, "deep audit 4: history");

      const fromHistory = page.waitForEvent("download");
      await history.getByRole("button", { name: /Download PDF report/ }).first().click();
      expect((await fromHistory).suggestedFilename()).toBe("sendlo-gmb-audit-2026-10-10.pdf");

      await page.setViewportSize({ width: 320, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
          message: "audit history must not scroll horizontally at 320px",
          timeout: 5_000,
          intervals: [100, 200, 400],
        })
        .toBeLessThanOrEqual(1);
      await axeClean(page, "deep audit 4: history at 320px");

      await history.getByRole("button", { name: "Open" }).first().click();
      await expect(page.getByText(/findings/).first()).toBeVisible();
      const fromAudit = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download PDF", exact: true }).click();
      expect((await fromAudit).suggestedFilename()).toBe("sendlo-gmb-audit-2026-10-10.pdf");
    });

    test("Action Center (GMB-AUDIT-5): list, status change, dismiss dialog, views, no overflow at 320px", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedAudit(AUDIT, AUDIT_FINDINGS);
      mock.seedAction({ id: "act-1", location_id: "loc-1" });
      mock.seedAction({ id: "act-2", location_id: "loc-1", title: "Reply to recent reviews", severity: "MEDIUM", status: "COMPLETED",
                        verification: "STILL_DETECTED", times_detected: 2 });
      mock.seedAction({ id: "act-3", location_id: "loc-1", title: "Add a logo", severity: "LOW", verification: "VERIFIED_FIXED",
                        verified_at: "2026-10-11T10:00:00+00:00" });
      await page.goto(LOC("loc-1", "actions"));
      const center = page.getByRole("region", { name: "Action Center" });
      await expect(center.getByRole("listitem")).toHaveCount(1);
      await axeClean(page, "action center: to do");

      const item = center.getByRole("listitem").first();
      await item.getByRole("button", { name: "Start" }).click();
      await expect(item.getByRole("status")).toHaveText("Marked in progress.");
      await item.getByRole("button", { name: "Dismiss" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axeClean(page, "action center: dismiss dialog");
      await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

      await center.getByRole("button", { name: /Marked done/ }).click();
      await expect(center.getByText("You marked this done, but the latest audit still found it")).toBeVisible();
      await center.getByRole("button", { name: /Verified fixed/ }).click();
      await expect(center.getByText("Verified fixed by a later audit")).toBeVisible();
      await axeClean(page, "action center: verified fixed");

      await page.setViewportSize({ width: 320, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
          message: "Action Center must not scroll horizontally at 320px",
          timeout: 5_000,
          intervals: [100, 200, 400],
        })
        .toBeLessThanOrEqual(1);
      await axeClean(page, "action center at 320px");
    });

    test("recurring audits (GMB-AUDIT-5): set up, details, pause, turn off, no overflow at 320px", async ({ page }) => {
      await start(page);
      await page.goto(LOC("loc-1", "audit"));
      const card = page.getByRole("region", { name: "Recurring audits" });
      await card.getByRole("button", { name: "Set up recurring audits" }).click();
      await card.getByLabel("How often").selectOption("2");
      await expect(card.getByText(/About 2.1 audits a month/)).toBeVisible();
      await axeClean(page, "recurring audits: set-up form");
      await card.getByRole("button", { name: "Turn on recurring audits" }).click();
      await expect(card.getByText(/Every 2 weeks on Monday at 09:00/)).toBeVisible();
      await axeClean(page, "recurring audits: active");

      await card.getByRole("button", { name: /Pause/ }).click();
      await expect(card.getByText("Paused by you.")).toBeVisible();

      await page.setViewportSize({ width: 320, height: 900 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
          message: "recurring audits must not scroll horizontally at 320px",
          timeout: 5_000,
          intervals: [100, 200, 400],
        })
        .toBeLessThanOrEqual(1);
      await axeClean(page, "recurring audits: paused at 320px");

      await card.getByRole("button", { name: "Turn off" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await axeClean(page, "recurring audits: turn-off confirmation");
      await page.getByRole("alertdialog").getByRole("button", { name: "Turn off" }).click();
      await expect(card.getByRole("button", { name: "Set up recurring audits" })).toBeVisible();
    });

    test("recurring series: list, create form (WEEKLY + custom interval), detail with paused reason, and occurrence history", async ({ page }) => {
      const { mock } = await start(page);
      mock.seedSeries({ id: "series-a11y", gmb_location_id: "loc-1", status: "PAUSED", paused_reason: "CONSECUTIVE_FAILURES" });
      mock.seedOccurrence({ id: "occ-a11y-1", series_id: "series-a11y", occurrence_date: "2026-09-20", status: "PUBLISHED" });
      mock.seedOccurrence({ id: "occ-a11y-2", series_id: "series-a11y", occurrence_date: "2026-09-21", status: "FAILED", failure_message: "Google did not confirm the post as submitted" });
      await page.goto(LOC("loc-1", "post-series"));
      await expect(page.getByRole("listitem")).toBeVisible();
      await axeClean(page, "series list");

      await btn(page, "Create series").click();
      const createDialog = page.getByRole("dialog", { name: /create a recurring series/i });
      await createDialog.getByRole("radio", { name: "Weekly on selected days" }).click();
      await createDialog.getByRole("checkbox", { name: "Mon" }).click();
      await axeClean(page, "series create: WEEKLY with a weekday picked");
      await createDialog.getByRole("radio", { name: "Custom interval" }).click();
      await axeClean(page, "series create: CUSTOM interval");
      await createDialog.getByRole("radio", { name: "After a number of posts" }).click();
      await axeClean(page, "series create: end-condition = number of posts");
      await btn(page, "Cancel").click();

      await page.goto(`${LOC("loc-1", "post-series")}&series=series-a11y`);
      await expect(page.getByText(/repeated publishing failures/i)).toBeVisible();
      await axeClean(page, "series detail: paused with a reason");
      const occurrences = page.getByRole("region", { name: /occurrence history/i });
      await expect(occurrences.getByText("Google did not confirm the post as submitted")).toBeVisible();
      await axeClean(page, "series occurrence history with a failure message");
    });
  });
}
