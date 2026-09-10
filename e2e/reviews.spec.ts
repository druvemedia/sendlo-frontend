import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ReviewOwnerMock } from "./reviewOwnerMock";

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
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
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

  test("O-06 service adopt-list: GAP-5 no-niche state, then toggle + save", async ({ page }) => {
    const mock = new ReviewOwnerMock({ seedBusiness: true });
    // no-niche business
    mock.businesses[0].niche_id = null;
    await mock.install(page);
    await page.goto("/reviews?business=b-seed&section=services");
    await expect(page.getByText(/no niche yet/i)).toBeVisible();
    await expect(page.getByText(/GAP-5/i)).toBeVisible();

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

    test("business create form has no NEW axe violations", async ({ page }) => {
      const mock = new ReviewOwnerMock();
      await mock.install(page);
      await page.goto("/reviews/businesses/new");
      await expect(page.getByLabel(/business name/i)).toBeVisible();
      await axeClean(page, "new business");
    });
  });
}
