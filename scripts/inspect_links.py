"""Reconnaissance: inspect what links the listing cards actually expose."""

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(BASE, wait_until="networkidle")

    card = page.locator("article").first
    print("card count:", page.locator("article").count())

    links = card.locator("a")
    print("links in first card:", links.count())
    for i in range(links.count()):
        link = links.nth(i)
        print(f"  [{i}] href={link.get_attribute('href')!r} text={link.inner_text()!r}")

    print("\n--- clicking the title link ---")
    title_link = card.get_by_role("link").first
    print("title href:", title_link.get_attribute("href"))
    title_link.click()
    page.wait_for_load_state("networkidle")
    print("url after click:", page.url)
    print("h1 count on new page:", page.locator("h1").count())
    if page.locator("h1").count():
        print("h1:", page.locator("h1").first.inner_text())

    browser.close()
