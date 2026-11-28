"""Diagnose the listing card navigation with explicit scrolling."""

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(BASE, wait_until="networkidle")

    link = page.locator("article").first.get_by_role("link").first
    link.scroll_into_view_if_needed()
    page.wait_for_timeout(300)

    box = link.bounding_box()
    print("link box after scroll:", box)

    cx = box["x"] + box["width"] / 2
    cy = box["y"] + box["height"] / 2
    top = page.evaluate(
        """([x, y]) => {
            const el = document.elementFromPoint(x, y);
            if (!el) return 'NOTHING AT POINT';
            const chain = [];
            let cur = el;
            while (cur && chain.length < 4) {
                chain.push(`${cur.tagName}.${cur.className?.toString().slice(0, 50)}`);
                cur = cur.parentElement;
            }
            return chain.join(' < ');
        }""",
        [cx, cy],
    )
    print("elementFromPoint:", top)

    print("navigating via goto...")
    page.goto(BASE + "/items/a1111111-1111-4111-8111-111111111111", wait_until="networkidle")
    print("url:", page.url)
    print("h1 count:", page.locator("h1").count())
    if page.locator("h1").count():
        print("h1:", page.locator("h1").first.inner_text())

    browser.close()
