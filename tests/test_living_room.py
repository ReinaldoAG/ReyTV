from pathlib import Path
from playwright.sync_api import sync_playwright

html=(Path(__file__).resolve().parents[1]/"index.html").read_text()
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width in (1280,1920):
        page=browser.new_page(viewport={"width":width,"height":width*9//16})
        errors, actions=[],[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def route(r):
            path=r.request.url.split("?")[0].split("/")[-1]
            if path=="index.html":
                r.fulfill(body=html,content_type="text/html; charset=utf-8")
            elif "/api/native/action" in r.request.url:
                actions.append(r.request.post_data_json)
                r.fulfill(json={"ok":True})
            elif "/api/native/status" in r.request.url:
                r.fulfill(json={"wifi":{},"bluetooth":{"available":True,"enabled":True,
                    "devices":[{"name":"BD Remote Control","address":"AA:BB:CC:DD:EE:FF",
                      "connected":True,"paired":False,"bonded":False,"trusted":False,
                      "services_resolved":True}]},"sound":{"available":True,"percent":30,
                                "outputs":[{"id":"hdmi","label":"TV HDMI","active":False}]}})
            elif path=="status":
                r.fulfill(json={"token":"demo","power":True,"ready":True,"full_update":True})
            else:
                r.fulfill(body="<title>Demo</title>",content_type="text/html")
        page.route("**/*",route)
        page.set_default_timeout(5000)
        url="http://127.0.0.1:18763/index.html?tv=1"
        page.goto(url+"&boot=fixture")
        assert page.locator(".app-card:focus").count() == 1
        page.wait_for_function("!document.documentElement.classList.contains('reveal-home')")
        assert page.evaluate("getComputedStyle(document.documentElement,'::after').content==='none'")
        page.goto(url)
        assert page.locator("html.reveal-home").count() == 0
        assert page.locator(".app-card").count()==8
        assert page.evaluate("document.querySelectorAll('.app-card').length===8 && [...document.querySelectorAll('.app-card')].every(a=>a.getBoundingClientRect().bottom<innerHeight)")
        page.keyboard.press("ArrowRight")
        page.keyboard.press("F2")
        page.keyboard.press("Enter")
        page.wait_for_url("https://www.netflix.com/")
        page.goto(url)
        assert page.locator(":focus").get_attribute("data-service")=="netflix"
        assert page.locator("[data-app-id=netflix]").get_attribute("aria-pressed")=="false"
        page.context.set_offline(True)
        page.keyboard.press("Enter")
        assert "Sin conexión" in page.locator("#notice").inner_text()
        page.context.set_offline(False)
        page.keyboard.press("F9")
        page.locator("[data-settings-category=sound]").click()
        page.locator("#outputs button").click()
        page.wait_for_timeout(150)
        assert actions==[{"operation":"sound_output","params":{"id":"hdmi"}}]
        page.locator("[data-settings-category=help]").click()
        page.locator("#safe-area").click()
        page.locator("[data-power=poweroff]").click()
        page.keyboard.press("Escape")
        assert len(actions)==1
        page.locator("[data-power=reboot]").click()
        page.locator("#confirm-power").click()
        page.wait_for_timeout(150)
        assert actions[-1]=={"operation":"power","params":{"action":"reboot","confirmed":True}}
        page.goto(url+"#control")
        page.reload()
        assert page.locator("#settings").is_visible()
        assert page.locator("body.safe-area").count()==1
        page.locator('[data-settings-category=bluetooth]').click()
        assert page.get_by_text('BD Remote Control').count() == 1
        assert page.get_by_text('Sin vínculo autenticado').count() == 1
        page.get_by_role('button', name='Confiar').click()
        page.wait_for_timeout(120)
        assert actions[-1] == {"operation":"bt_trust","params":{"address":"AA:BB:CC:DD:EE:FF"}}
        assert page.get_by_role('button', name='Olvidar').count() == 0
        page.locator('[data-settings-category=help]').click()
        page.locator("#remote-key-test").click()
        page.locator("#remote-capture").wait_for()
        page.keyboard.press("ArrowRight")
        assert "ArrowRight" in page.locator("#remote-last").inner_text()
        page.keyboard.press("Escape")
        assert not page.locator("#modal").is_visible()
        assert not errors, errors
        page.close()
    browser.close()
print("Living Room 720p y 1080p OK")
