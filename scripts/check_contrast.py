"""Report exact axe-core colour-contrast failures."""

from playwright.sync_api import sync_playwright
from axe_core_python.sync_playwright import Axe
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    for path in ["/", "/login"]:
        page.goto(BASE + path, wait_until="networkidle")
        axe = Axe(page)
        results = axe.run()

        print(f"\n=== {path} ===")
        for violation in results["violations"]:
            if violation["impact"] in ("critical", "serious"):
                print(f"  [{violation['impact']}] {violation['id']}: {violation['help']}")
                for node in violation["nodes"]:
                    print(f"     target: {node['target']}")
                    for check in node.get("any", []):
                        print(f"       {check.get('message', '')}")
                        data = check.get("data", {})
                        if data:
                            print(f"       data: {data}")

    browser.close()
