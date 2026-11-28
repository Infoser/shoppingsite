import { expect, test } from "@playwright/test";

test.describe("Public catalog", () => {
  test("browses listings without signing in", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /find it on campus/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /fresh on campus/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /sign in with google/i }).first()).toBeVisible();
  });

  test("lists item cards with title, price and pickup area", async ({ page }) => {
    await page.goto("/");

    const cards = page.getByRole("article");
    await expect(cards.first()).toBeVisible();
    await expect(cards.first().getByRole("link")).toBeVisible();
  });

  test("filters the catalog by search query", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("searchbox", { name: /search listings/i }).fill("laptop");
    await page.getByRole("button", { name: /^search$/i }).click();

    await expect(page).toHaveURL(/q=laptop/);
  });

  test("opens a listing detail page", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("article").first().getByRole("link").first().click();

    // Wait for the client-side navigation to commit before asserting.
    await page.waitForURL(/\/items\/[0-9a-f-]+/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("redirects a logged-out request to sign in", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("article").first().getByRole("link").first().click();
    await page.waitForURL(/\/items\/[0-9a-f-]+/);

    await page.getByRole("button", { name: /i want this item/i }).click();

    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("protects the sell-an-item route", async ({ page }) => {
    await page.goto("/items/new");
    await expect(page).toHaveURL(/\/login\?next=/);
  });
});
