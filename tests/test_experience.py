"""Catálogos simulados sin cuentas, cookies ni conexiones a plataformas."""
import json
from pathlib import Path
import sys
import tempfile
from playwright.sync_api import sync_playwright
from youtube_tv_scenarios import check_youtube

EXT = Path(__file__).resolve().parents[1]/"experience"
manifest = json.loads((EXT/"manifest.json").read_text())
assert manifest["manifest_version"] == 3
assert not manifest.get("permissions") and not manifest.get("host_permissions")
cases = [
    ("https://www.youtube.com/", 'ytd-rich-item-renderer', 'id="thumbnail" href="/watch?v='),
    ("https://www.netflix.com/browse", 'div class="title-card"', 'href="/watch/'),
    ("https://www.primevideo.com/", 'main', 'href="/detail/'),
]
installed = "--installed" in sys.argv
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    args = [f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"] if installed else []
    context = p.chromium.launch_persistent_context(tmp, headless=True, args=args,
                                                    channel="chromium" if installed else None)
    for url,container,attrs in cases:
        page = context.new_page()
        errors = []
        page.on("pageerror",lambda e: errors.append(str(e)))
        html = f'<style>a{{display:inline-block;width:200px;height:80px}}</style><{container}>'
        html += ''.join(f'<a {attrs}{i}">{i}</a>' for i in range(2))
        html += f'</{container.split()[0]}><input type=password>'
        page.route("**/*",lambda r:r.fulfill(body=html,content_type="text/html"))
        page.goto(url)
        if not installed:
            entry = next(e for e in manifest["content_scripts"] if e["matches"][0][:-1] in url)
            for file in entry["js"]:
                page.add_script_tag(path=str(EXT/file))
        def press(key):
            return page.evaluate("""key=>document.activeElement.dispatchEvent(
                new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))""",key)
        if "netflix.com" in url:
            # En Netflix el mando funciona sin activar F6 primero.
            assert not press("ArrowRight")
            assert page.locator("[data-reytv-focus]").inner_text()=="1"
            assert not press("Escape")
            assert not page.locator("[data-reytv-focus]").count()
            assert not press("F6")
        else:
            assert press("ArrowRight")
            assert not press("F6"), url
            assert page.locator("[data-reytv-focus]").inner_text()=="0"
        assert not press("ArrowRight")
        assert page.locator("[data-reytv-focus]").inner_text()=="1"
        assert not press("Escape")
        assert not page.locator("[data-reytv-focus]").count()
        page.locator("input").focus()
        assert press("F6") and press("ArrowLeft")
        page.locator("input").evaluate("e=>e.blur()")
        page.evaluate("history.pushState({},'', '/login')")
        assert press("F6") and not page.locator("[data-reytv-focus]").count()
        assert not errors, errors
        page.close()
    # El selector de perfiles de Netflix usa una estructura diferente al catálogo.
    profile=context.new_page()
    profile_html=(
        '<div class="profiles-gate-container">'
        '<a class="profile-link" href="/browse?profile=1" style="display:inline-block;width:160px;height:90px">Uno</a>'
        '<a class="profile-link" href="/browse?profile=2" style="display:inline-block;width:160px;height:90px">Dos</a>'
        '</div><input type="password" id="password">'
    )
    profile.route("**/*",lambda r:r.fulfill(body=profile_html,content_type="text/html"))
    profile.goto("https://www.netflix.com/profiles")
    if not installed:
        profile.add_script_tag(path=str(EXT/"netflix.js"))
        profile.add_script_tag(path=str(EXT/"catalog.js"))
    def profile_key(key):
        return profile.evaluate("""key=>document.activeElement.dispatchEvent(
            new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))""",key)
    assert not profile_key("ArrowRight")
    assert profile.locator("[data-reytv-focus]").inner_text()=="Dos"
    assert not profile_key("Enter")
    profile.wait_for_url("**/browse?profile=2")
    profile.locator("#password").focus()
    assert profile_key("ArrowLeft"),"No capturar flechas en contraseñas"
    profile.close()

    # Netflix 2026 puede renderizar tarjetas con botones y nombres cambiantes,
    # sin las clases legacy ".title-card" ni enlaces "/watch/".
    modern=context.new_page()
    modern_html=(
        '<header><a href="/browse" id="topnav" style="display:inline-block;width:100px;height:36px">Menú</a></header>'
        '<main><button id="posterA" style="width:180px;height:110px"><img alt="Película A" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E"></button>'
        '<button id="posterB" style="width:180px;height:110px"><img alt="Película B" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E"></button></main>'
    )
    modern.route("**/*",lambda r:r.fulfill(body=modern_html,content_type="text/html"))
    modern.goto("https://www.netflix.com/browse")
    if not installed:
        modern.add_script_tag(path=str(EXT/"netflix.js"))
        modern.add_script_tag(path=str(EXT/"catalog.js"))
    def modern_key(key):
        return modern.evaluate("""key=>document.activeElement.dispatchEvent(
            new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))""",key)
    assert not modern_key("ArrowRight")
    assert modern.locator("[data-reytv-focus]").get_attribute("id")=="posterB"
    assert not modern_key("Escape")
    assert not modern_key("F6")
    assert modern.locator("#remote-check").count()==0
    assert "ReyTV Experience activa" in modern.locator("body").inner_text()
    assert modern.locator("[data-reytv-focus]").get_attribute("id")=="posterA"
    modern.close()

    # Un diálogo oculto no debe bloquear un catálogo moderno.
    custom=context.new_page()
    custom_html=(
        '<div role="dialog" style="display:none">oculto</div>'
        '<main><div id="a" style="display:inline-block;cursor:pointer;width:180px;height:100px" onclick="this.dataset.clicked=1"><img alt="A" style="width:100%;height:100%"></div>'
        '<div id="b" style="display:inline-block;cursor:pointer;width:180px;height:100px" onclick="this.dataset.clicked=1"><img alt="B" style="width:100%;height:100%"></div></main>'
    )
    custom.route("**/*",lambda r:r.fulfill(body=custom_html,content_type="text/html"))
    custom.goto("https://www.netflix.com/browse")
    if not installed:
        custom.add_script_tag(path=str(EXT/"netflix.js"))
        custom.add_script_tag(path=str(EXT/"catalog.js"))
    custom.keyboard.press("F6")
    assert custom.locator("[data-reytv-focus]").get_attribute("id")=="a"
    custom.keyboard.press("ArrowRight")
    assert custom.locator("[data-reytv-focus]").get_attribute("id")=="b"
    custom.keyboard.press("Enter")
    assert custom.locator("#b").get_attribute("data-clicked")=="1"
    custom.close()

    # F6 distingue "extensión activa sin tarjetas" de extensión no cargada.
    empty=context.new_page()
    empty.route("**/*",lambda r:r.fulfill(body="<p>Catálogo vacío</p>",content_type="text/html"))
    empty.goto("https://www.netflix.com/browse")
    if not installed:
        empty.add_script_tag(path=str(EXT/"netflix.js"))
        empty.add_script_tag(path=str(EXT/"catalog.js"))
    assert not empty.evaluate("""()=>document.dispatchEvent(
        new KeyboardEvent('keydown',{key:'F6',bubbles:true,cancelable:true}))""")
    assert "No se detectaron tarjetas" in empty.locator("body").inner_text()
    assert "DOM 0" in empty.locator("body").inner_text()
    empty.close()
    check_youtube(context, installed)
    context.close()
print("Catálogos y exclusión de credenciales OK", "MV3" if installed else "scripts")
