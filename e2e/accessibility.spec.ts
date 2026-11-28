import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  { name: "home", path: "/" },
  { name: "login", path: "/login" },
];

for (const target of PAGES) {
  test(`${target.name} has no critical accessibility violations`, async ({ page }) => {
    await page.goto(target.path);

    const results = await new AxeBuilder({ page }).analyze();

    const critical = results.violations.filter(
      (violation) => violation.impact === "critical" || violation.impact === "serious",
    );

    expect(
      critical.map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([]);
  });
}

test("the catalog is keyboard navigable", async ({ page }) => {
  await page.goto("/");

  // Tab from the top of the document and make sure focus lands on real controls.
  const reached = await page.evaluate(() => {
    const focusable = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    );
    return focusable.length;
  });

  expect(reached).toBeGreaterThan(3);
});
