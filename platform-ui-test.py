"""Optional Chromium end-to-end local UI smoke test (requires Playwright and Chromium)."""
import json, os, pathlib, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).parent.resolve()
with tempfile.TemporaryDirectory(dir=ROOT) as folder:
    env={**os.environ,"LEVELLED_DB":str(pathlib.Path(folder)/"ui.sqlite3")}
    seed=json.loads(subprocess.check_output([sys.executable,str(ROOT/"platform-server.py"),"seed"],env=env))
    proc=subprocess.Popen([sys.executable,str(ROOT/"platform-server.py"),"serve"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for i in range(60):
            try:
                urllib.request.urlopen("http://127.0.0.1:8000",timeout=.5).close();break
            except OSError:time.sleep(.1)
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            page=browser.new_page(viewport={"width":1280,"height":920});errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto("http://127.0.0.1:8000")
            page.get_by_role("button",name="Have an invitation? Activate account").click()
            page.get_by_label("Invitation code").fill(seed["child"]["invitation"])
            page.get_by_label("Password",exact=True).fill("Fictional-test-password-2026!")
            page.get_by_role("button",name="Activate account",exact=True).click()
            page.get_by_label("Account code or email").fill(seed["child"]["login"])
            page.get_by_label("Password",exact=True).fill("Fictional-test-password-2026!")
            page.get_by_role("button",name="Sign in",exact=True).click()
            page.get_by_role("heading",name="Player #"+seed["child"]["number"]).wait_for()
            page.get_by_role("button",name="Welfare",exact=True).click()
            page.get_by_role("button",name="Start check-in").click()
            page.get_by_role("heading",name="Body Battery & Sleep").wait_for()
            page.get_by_role("button",name="Continue").click()
            page.get_by_role("button",name="Rest day",exact=True).click()
            page.get_by_role("button",name="Continue").click()
            page.get_by_role("button",name="Nothing hurts today").click()
            page.get_by_role("button",name="Continue").click()
            page.get_by_role("button",name="Continue").click()
            page.get_by_role("button",name="Done",exact=True).click()
            page.get_by_role("heading",name="Check-in complete").wait_for()
            page.get_by_role("button",name="Done",exact=True).click()
            page.get_by_text("The Quick Pulse",exact=True).wait_for()
            page.get_by_role("button",name="Sign out").click()
            page.get_by_role("heading",name="Welcome to Levelled").wait_for()
            assert not errors,errors
            browser.close()
        print("PASS: login, activation, real shared-server check-in and sign-out")
    finally:
        proc.terminate();proc.wait(timeout=10)
