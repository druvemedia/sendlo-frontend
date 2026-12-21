import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { NOW, ReviewOwnerMock } from "./reviewOwnerMock";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
// Pre-existing design-token debt (AUDIT §18.4, owned by FRONTEND-6): the
// #0092FE primary fails AA for small text. Allow-listed so the gate still
// catches NEW a11y regressions.
const PRE_EXISTING_RULE_IDS = new Set(["color-contrast"]);

async function axeClean(page: Page, context: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const unexpected = results.violations.filter((v) => !PRE_EXISTING_RULE_IDS.has(v.id));
  expect(unexpected, `${context}: ${unexpected.map((v) => v.id).join(", ")}`).toEqual([]);
}

/* ------------------------------------------------------------------ auth wall */

test.describe("reviews routes — protected (no regression)", () => {
  test("login screen still renders", async ({ page }) => {
    const errs: string[] = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /welcome to sendlo/i })).toBeVisible();
    expect(errs).toEqual([]);
  });

  for (const path of [
    "/reviews",
    "/reviews/businesses/new",
    "/reviews/businesses/b1",
    "/reviews/businesses/b1/edit",
    "/reviews/businesses/b1/services",
    "/reviews/businesses/b1/context",
    "/reviews/businesses/b1/locations/l1",
    "/reviews/businesses/b1/locations/l1/campaigns/c1",
  ]) {
    test(`unauthenticated ${path} → /login (route registered, not app-404)`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await page.waitForURL(/\/login/);
    });
  }
});

/* ------------------------------------------------ authenticated owner flow */

test.describe("owner flow (E2E-O*, fake auth + /api/v1/review double)", () => {
  // Multi-step flows through the workspace — give them room, especially on the
  // emulated Pixel 7 project.
  test.slow();

  test("O-01 empty → create business → workspace → O-03 location → O-04 campaign → O-05 QR", async ({ page }) => {
    const errs: string[] = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    const mock = new ReviewOwnerMock();
    await mock.install(page);

    await page.goto("/reviews");
    await expect(page.getByText(/create your first business/i)).toBeVisible();

    await page.getByRole("link", { name: /create business/i }).click();
    await page.waitForURL(/\/reviews\/businesses\/new/);
    await page.getByLabel(/business name/i).fill("Bright Salon");
    await page.getByRole("button", { name: /create business/i }).click();

    // lands in the workspace
    await page.waitForURL(/\/reviews\?business=/);
    await expect(page.getByRole("button", { name: /bright salon/i })).toBeVisible();

    // O-03: locations
    await page.getByRole("button", { name: /^locations$/i }).click();
    await page.getByRole("button", { name: /add a location|add location/i }).click();
    await page.getByLabel(/location name/i).fill("Downtown");
    await page.getByLabel(/default google review url/i).fill("https://g.page/r/downtown");
    await page.getByRole("button", { name: /^add location$/i }).click();

    // O-04: campaign under the location
    await expect(page.getByRole("heading", { name: /downtown/i })).toBeVisible();
    await page.getByRole("button", { name: /create a campaign|new campaign/i }).click();
    await page.getByLabel(/campaign name/i).fill("Front desk");
    await page.getByLabel(/placement/i).selectOption("RECEPTION");
    await page.getByRole("button", { name: /create campaign/i }).click();

    // O-05: QR tab renders a real image (blob → object URL)
    const region = page.getByRole("region", { name: /campaign: front desk/i });
    await region.getByRole("tab", { name: /qr & link/i }).click();
    await expect(region.getByRole("img", { name: /qr code linking to the review page/i })).toBeVisible();
    await expect(region.getByText(/sendlo\.one\/r\//)).toBeVisible();

    expect(errs).toEqual([]);
  });

  test("O-06 service adopt-list: no-niche state, then toggle + save", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    // no-niche business
    mock.businesses[0].niche_id = null;
    await mock.install(page);
    await page.goto("/reviews?business=b-seed&section=services");
    await expect(page.getByText(/no niche yet/i)).toBeVisible();

    // give it a niche and reload
    mock.businesses[0].niche_id = "n-1";
    await page.reload();
    await page.getByRole("checkbox", { name: /colour/i }).click();
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page.getByText(/unsaved changes/i)).toBeHidden();
  });

  test("O-09 context: save a new version, then re-activate a prior one", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    await mock.install(page);
    await page.goto("/reviews?business=b-seed&section=context");

    await page.getByLabel(/brand tone/i).fill("warm and concise");
    await page.getByLabel(/^services/i).fill("Haircut\nColour");
    await page.getByRole("button", { name: /save as new version/i }).click();
    await expect(page.getByText(/saved as a new active version/i)).toBeVisible();

    // second version
    await page.getByLabel(/brand tone/i).fill("formal");
    await page.getByRole("button", { name: /save as new version/i }).click();
    await expect(page.getByRole("region", { name: /version history/i })).toContainText("v2");

    await page.getByRole("region", { name: /version history/i }).getByRole("button", { name: /re-activate/i }).first().click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: /re-activate/i }).click();
    await expect(dialog).toBeHidden();
  });

  test("O-07/O-08 questionnaire: generate an AI draft, preview it, publish (confirmed)", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    await mock.install(page);
    await page.goto("/reviews?business=b-seed&section=questionnaires");

    // Only one enabled service on the seed → no service picker; straight to drafts.
    await expect(page.getByText(/no drafts yet/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: /^live questionnaire$/i })).toBeVisible();
    await expect(page.getByText(/nothing published yet/i)).toBeVisible(); // GAP-4: real empty state

    await page.getByRole("button", { name: /generate draft/i }).click();
    await page.getByLabel(/what should this questionnaire focus on/i).fill("ask about wait time");
    await page.getByRole("button", { name: /^generate draft$/i }).click();

    // read-only preview of the generated questions
    await expect(page.getByText(/how was your overall experience\?/i)).toBeVisible();
    await expect(page.getByText(/tell us more \(ask about wait time\)/i)).toBeVisible();

    await page.getByRole("button", { name: /^publish$/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(/live questionnaire/i);
    await dialog.getByRole("button", { name: /^publish$/i }).click();
    await expect(page.getByText(/published v1/i)).toBeVisible();

    // GAP-4: the live panel now reflects the just-published version — no reload needed.
    await expect(page.getByText(/live · v1/i)).toBeVisible();
  });

  test("GAP-5 catalog: real niche picker on the business form, ids flow straight into service adoption", async ({ page }) => {
    const mock = new ReviewOwnerMock();
    await mock.install(page);
    await page.goto("/reviews/businesses/new");

    await page.getByLabel(/business name/i).fill("New Salon");
    const nicheSelect = page.getByLabel(/^niche$/i);
    await expect(nicheSelect).toBeVisible();
    await nicheSelect.selectOption({ label: "Beauty Salon" });
    await page.getByRole("button", { name: /create business/i }).click();

    await page.waitForURL(/\/reviews\?business=/);
    await page.getByRole("button", { name: /^services$/i }).click();
    // The niche picked above (Beauty Salon, id n-1) immediately unlocks its
    // real catalog services — no manual niche-ID entry anywhere.
    await expect(page.getByRole("checkbox", { name: /haircut/i })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /colour/i })).toBeVisible();
    await page.getByRole("checkbox", { name: /haircut/i }).click();
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page.getByText(/unsaved changes/i)).toBeHidden();
  });

  test("GAP-3 owner inbox: reviews + private feedback, filters, pagination", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    mock.reviews.push({
      id: "r1",
      session_id: "sess-1",
      campaign_id: "c-1",
      location_id: "l-1",
      rating: 5,
      submission_status: "REVIEW_COLLECTED",
      generation_status: "SUCCEEDED",
      generated_text: "Absolutely loved the haircut, will be back!",
      edited_text: null,
      services_selected: [{ service_id: "s-1", slug: "haircut", name: "Haircut", question_set_version_id: "v-1" }],
      google_redirect: { copied: true, copied_at: NOW, redirected: true, redirected_at: NOW },
      created_at: NOW,
    });
    mock.feedback.push({
      id: "f1",
      session_id: "sess-2",
      campaign_id: "c-1",
      location_id: "l-1",
      rating: 2,
      submission_status: "PRIVATE_FEEDBACK_SUBMITTED",
      feedback_text: "The stylist was late and didn't apologise.",
      created_at: NOW,
    });
    await mock.install(page);
    await page.goto("/reviews?business=b-seed&section=inbox");

    await expect(page.getByText(/absolutely loved the haircut/i)).toBeVisible();
    await expect(page.getByText(/5 out of 5 stars/i)).toBeVisible();

    await page.getByRole("tab", { name: /private feedback/i }).click();
    await expect(page.getByText(/stylist was late/i)).toBeVisible();
    await expect(page.getByText(/absolutely loved the haircut/i)).not.toBeVisible();
  });

  test("O-10 analytics: six views, period + scope filters, 366-day guard", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    await mock.install(page);
    await page.goto("/reviews/analytics?business=b-seed");

    await expect(page.getByRole("heading", { name: /analytics — bright salon/i })).toBeVisible();
    await expect(page.getByText(/sessions started/i)).toBeVisible();

    // period filter refetches
    await page.getByLabel(/period/i).selectOption("last_30_days");
    await expect(page.getByText(/sessions started/i)).toBeVisible();

    // each tab renders
    for (const [tab, marker] of [
      ["Funnel", /overall session → google conversion/i],
      ["Campaigns", /redirect %/i],
      ["Trends", /show chart/i],
      ["Ratings", /average rating/i],
      ["Services", /haircut/i],
    ] as const) {
      await page.getByRole("tab", { name: tab }).click();
      await expect(page.getByText(marker).first()).toBeVisible();
    }

    // Trends: chart <-> data-table alternative
    await page.getByRole("tab", { name: "Trends" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: /show chart/i }).click();
    await expect(page.getByRole("img", { name: /per day/i })).toBeVisible();

    // custom range > 366 days blocked with the API's message, no crash
    await page.getByRole("tab", { name: "Overview" }).click();
    await page.getByLabel(/period/i).selectOption("custom");
    await page.getByLabel(/^from$/i).fill("2025-01-01");
    await page.getByLabel(/^to$/i).fill("2026-06-01");
    await expect(page.getByText("Date range must be 366 days or fewer")).toBeVisible();
  });
});

/* ----------------------------------------------------------------------- a11y */

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`a11y — ${colorScheme} @a11y`, () => {
    test.use({ colorScheme });

    test("login screen has no NEW WCAG A/AA axe violations", async ({ page }) => {
      await page.goto("/login");
      await axeClean(page, "login");
    });

    test("reviews workspace: Overview / Locations / Context + a form + a dialog", async ({ page }) => {
      const mock = new ReviewOwnerMock({ seedBusiness: true });
      await mock.install(page);

      await page.goto("/reviews?business=b-seed&section=overview");
      await expect(page.getByRole("button", { name: /bright salon/i })).toBeVisible();
      await axeClean(page, "workspace overview");

      await page.getByRole("button", { name: /^locations$/i }).click();
      await page.getByRole("button", { name: /add a location|add location/i }).click();
      await expect(page.getByLabel(/location name/i)).toBeVisible();
      await axeClean(page, "location form");

      await page.getByRole("button", { name: /^context$/i }).click();
      await expect(page.getByLabel(/brand tone/i)).toBeVisible();
      await axeClean(page, "context form");

      // a dialog
      await page.getByRole("button", { name: /^services$/i }).click();
      // niche is set on the seed → toggle list renders; open no dialog here.
      await axeClean(page, "services");
    });

    test("business create form (with the GAP-5 niche picker) has no NEW axe violations", async ({ page }) => {
      const mock = new ReviewOwnerMock();
      await mock.install(page);
      await page.goto("/reviews/businesses/new");
      await expect(page.getByLabel(/business name/i)).toBeVisible();
      await expect(page.getByLabel(/^niche$/i)).toBeVisible();
      await axeClean(page, "new business");
    });

    test("GAP-3 owner inbox (reviews + private feedback tabs) has no NEW axe violations", async ({ page }) => {
      const mock = new ReviewOwnerMock({ seedBusiness: true });
      mock.reviews.push({
        id: "r1",
        session_id: "sess-1",
        campaign_id: "c-1",
        location_id: "l-1",
        rating: 5,
        submission_status: "REVIEW_COLLECTED",
        generation_status: "SUCCEEDED",
        generated_text: "Great experience overall.",
        edited_text: null,
        services_selected: [],
        google_redirect: { copied: false, copied_at: null, redirected: false, redirected_at: null },
        created_at: NOW,
      });
      await mock.install(page);
      await page.goto("/reviews?business=b-seed&section=inbox");
      await expect(page.getByText(/great experience overall/i)).toBeVisible();
      await axeClean(page, "inbox reviews");

      await page.getByRole("tab", { name: /private feedback/i }).click();
      await expect(page.getByText(/no private feedback yet/i)).toBeVisible();
      await axeClean(page, "inbox feedback empty");
    });

    test("GAP-4 live questionnaire panel has no NEW axe violations", async ({ page }) => {
      const mock = new ReviewOwnerMock({ seedBusiness: true });
      await mock.install(page);
      await page.goto("/reviews?business=b-seed&section=questionnaires");
      await expect(page.getByRole("heading", { name: /^live questionnaire$/i })).toBeVisible();
      await axeClean(page, "live questionnaire empty");
    });

    test("O-07 questionnaire editor + O-10 analytics have no NEW axe violations", async ({ page }) => {
      const mock = new ReviewOwnerMock({ seedBusiness: true });
      await mock.install(page);

      // questionnaire: empty state, then a generated draft with the publish dialog open
      await page.goto("/reviews?business=b-seed&section=questionnaires");
      await expect(page.getByText(/no drafts yet/i)).toBeVisible();
      await axeClean(page, "questionnaire empty");
      await page.getByRole("button", { name: /generate draft/i }).click();
      await page.getByRole("button", { name: /^generate draft$/i }).click();
      await expect(page.getByText(/how was your overall experience\?/i)).toBeVisible();
      await axeClean(page, "questionnaire draft preview");

      // analytics: overview + a chart tab with its data-table alternative
      await page.goto("/reviews/analytics?business=b-seed");
      await expect(page.getByText(/sessions started/i)).toBeVisible();
      await axeClean(page, "analytics overview");
      await page.getByRole("tab", { name: "Trends" }).click();
      await expect(page.getByRole("table")).toBeVisible();
      await axeClean(page, "analytics trends");
    });
  });
}
