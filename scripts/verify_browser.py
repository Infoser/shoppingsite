"""Browser verification for BitMart.

Walks the public catalog, a listing detail page, and the login redirect,
capturing screenshots and console errors along the way.
"""

import sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3000"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "C:/Users/LOQ/AppData/Local/Temp/opencode/bitmart-shots"

console_errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    page.on(
        "console",
        lambda msg: console_errors.append(f"{msg.type}: {msg.text}")
        if msg.type in ("error", "warning")
        else None,
    )
    page.on("pageerror", lambda err: console_errors.append(f"pageerror: {err}"))

    # ── Home / catalog ────────────────────────────────────────────────
    page.goto(BASE, wait_until="networkidle")
    page.screenshot(path=f"{SHOTS}/01-home.png", full_page=True)
    print("HOME h1:", page.locator("h1").first.inner_text())
    print("HOME cards:", page.locator("article").count())

    # ── Mobile view ───────────────────────────────────────────────────
    page.set_viewport_size({"width": 375, "height": 812})
    page.reload(wait_until="networkidle")
    page.screenshot(path=f"{SHOTS}/02-home-mobile.png", full_page=True)
    page.set_viewport_size({"width": 1440, "height": 900})

    # ── Search ────────────────────────────────────────────────────────
    page.get_by_role("searchbox", name="Search listings").fill("laptop")
    page.get_by_role("button", name="Search", exact=True).click()
    page.wait_for_url("**/?q=laptop")
    page.wait_for_load_state("networkidle")
    page.screenshot(path=f"{SHOTS}/03-search.png", full_page=True)
    print("SEARCH url:", page.url)
    print("SEARCH cards:", page.locator("article").count())

    # ── Listing detail ────────────────────────────────────────────────
    page.goto(BASE, wait_until="networkidle")
    page.locator("article").first.get_by_role("link").first.click()
    page.wait_for_url("**/items/**")
    page.wait_for_load_state("networkidle")
    page.screenshot(path=f"{SHOTS}/04-listing.png", full_page=True)
    print("DETAIL h1:", page.locator("h1").first.inner_text())
    print("DETAIL url:", page.url)

    # ── Request → login redirect ──────────────────────────────────────
    request_btn = page.get_by_role("button", name="I want this item")
    if request_btn.count():
        request_btn.click()
        page.wait_for_url("**/login**")
        print("REQUEST redirect:", page.url)
        page.screenshot(path=f"{SHOTS}/05-login.png", full_page=True)
    # ── Protected route redirect ──────────────────────────────────────
    page.goto(f"{BASE}/items/new", wait_until="networkidle")
    print("PROTECTED redirect:", page.url)
    page.screenshot(path=f"{SHOTS}/06-protected.png", full_page=True)

    # ── Login page ────────────────────────────────────────────────────
    page.goto(f"{BASE}/login", wait_until="networkidle")
    page.screenshot(path=f"{SHOTS}/07-login.png", full_page=True)
    print("LOGIN h1:", page.locator("h1").first.inner_text())

    browser.close()

print("\n--- CONSOLE ISSUES ---")
if console_errors:
    for err in console_errors:
        print(err)
else:
    print("none")
