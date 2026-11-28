import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";

const BASE = "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  for (const path of ["/", "/login"]) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    const results = await new AxeBuilder({ page }).analyze();

    console.log(`\n=== ${path} ===`);
    for (const violation of results.violations) {
      if (violation.impact !== "critical" && violation.impact !== "serious") continue;
      console.log(`  [${violation.impact}] ${violation.id}: ${violation.help}`);
      for (const node of violation.nodes) {
        console.log(`     target: ${JSON.stringify(node.target)}`);
        console.log(`     html: ${node.html.slice(0, 140)}`);
        for (const check of node.any ?? []) {
          console.log(`       ${check.message}`);
          if (check.data) console.log(`       data: ${JSON.stringify(check.data)}`);
        }
      }
    }
  }

  await browser.close();
}

void main();
