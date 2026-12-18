"""Chromium sin acceso a Netflix. --installed comprueba MV3 en dos arranques."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import os
import shutil
import subprocess
import sys
import tempfile
from netflix_catalog_scenarios import check_catalogue, check_sidebar

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "experience"
INSTALLED = "--installed" in sys.argv
HTML = """<!doctype html><html lang="es"><meta charset="utf-8">
<style>
body{background:#141414;margin:0;color:white;font:20px Arial}
header{position:sticky;top:0;background:#101010;z-index:2;padding:20px 40px}
button,a{background:none;border:none;font:inherit;color:white;padding:5px 12px}
b{color:#fa1830;letter-spacing:-1px;margin-right:24px;font-size:26px}
.billboard{padding:22px 40px;background:linear-gradient(105deg,#142334,#273d47 45%,#0c1319)}
.billboard button{background:white;color:black;border-radius:4px;margin-right:12px}
h1{margin:0 0 18px}
h2{margin:24px 0 14px}
.slider{position:relative}
.native{overflow-x:auto;display:flex}
.slider-item{flex:none;width:20%;box-sizing:border-box}
.title-card{display:flex;align-items:end;box-sizing:border-box;width:100%;aspect-ratio:16/9;
font-weight:bold;padding:16px;border-radius:5px;background:linear-gradient(0deg,#0009,transparent),
radial-gradient(ellipse at 70% 110%,#121725 38%,transparent 39%),
radial-gradient(circle at 64% 42%,#ffdda0 12%,transparent 12.5%),
linear-gradient(160deg,hsl(var(--tone) 54% 24%),hsl(var(--tone) 72% 66%))}
.paged{overflow:hidden}
.paged .sliderContent{display:flex;transition:transform .18s}
.handle{position:absolute;top:0;bottom:0;opacity:0}
.handleNext{right:0}.handlePrev{left:0}
[role=dialog]{position:fixed;inset:25%;background:#283646;z-index:3}
</style>
<header><b>NETFLIX</b><a href="/browse">Inicio</a><button>Series</button><button>Películas</button>
<button>Juegos</button><button>Novedades populares</button><button>Mi Netflix</button>
<button>Buscar</button><button>Perfil</button></header>
<section class="billboard"><h1>El último horizonte</h1><button>▶ Reproducir</button><button>Más información</button></section>
<main></main><input><script>
const titles=['Aurora','Norte','El viaje','Planeta rojo','Océano','La isla','Origen','Bosque','Medianoche','Viento'];
function cards(id,start,count){
 return Array.from({length:count},(_,j)=>{
 const i=start+j;
 return '<div class="slider-item"><a class="title-card" style="--tone:'+((i*67+id*118)%360)+'" href="/title/'+id+'-'+i+'">'+titles[(i+id*3)%10]+'</a></div>';
 }).join('');
}
['Para ti','Tendencias','Nuevos estrenos','Tu lista','Comedias','Series'].forEach((name,id)=>{
 const paged=id===1||id===2;
 const section=document.createElement('section');
 section.className='lolomoRow';
 section.innerHTML='<h2 class="rowHeader">'+name+'</h2><div class="slider '+(paged?'paged':'')+'"><div class="sliderContent '+(paged?'':'native')+'">'+cards(id,0,id===2?5:id===3?2:10)+'</div></div>';
 document.querySelector('main').append(section);
 const track=section.querySelector('.sliderContent');
 if(paged)for(const dir of [-1,1]){
 const btn=document.createElement('button');
 btn.className='handle handle'+(dir>0?'Next':'Prev');
 btn.onclick=()=>{
 if(id===1)track.style.transform='translateX('+(dir>0?-100:0)+'%)';
 else setTimeout(()=>track.innerHTML=cards(id,dir>0?5:0,5),210);
 };
 section.querySelector('.slider').append(btn);
 }
});
document.addEventListener('click',e=>{if(e.target.matches('.title-card')){e.preventDefault();document.body.dataset.clicked=e.target.pathname;}});
</script></html>"""


def open_page(ctx, url="/browse"):
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.fulfill(body=HTML, content_type="text/html"))
    page.goto("https://www.netflix.com" + url)
    if not INSTALLED:
        for file in ("netflix.js", "catalog.js"):
            page.add_script_tag(path=str(EXT / file))
    return page


def sync_extension(tmp, revision, version):
    app = tmp / "beta" / revision
    shutil.copytree(EXT, app / "experience")
    path = app / "experience/manifest.json"
    manifest=dict(json.loads(path.read_text()), version=version)
    if version == "1.0.3":
        # La versión anterior se inyectaba cuando ya existía el body.
        for entry in manifest["content_scripts"]:
            entry.pop("run_at",None)
        (app / "experience/catalog.js").write_text("document.body.dataset.old='yes';")
    path.write_text(json.dumps(manifest))
    source = (ROOT / "linux/reytv-tv-session").read_text()
    block = source.split("# Copia física permanente:", 1)[1].split('[ -s "$APP/index.html" ]', 1)[0]
    subprocess.run(["bash", "-ec", block[block.index("if [["):]],
                   env=dict(os.environ, APP=str(app), REYTV_CHANNEL="beta"), check=True)
    return app.parent / "experience-local"


def browser(p, tmp, ext):
    args = [f"--disable-extensions-except={ext}", f"--load-extension={ext}"] if INSTALLED else []
    return p.chromium.launch_persistent_context(tmp / "profile", args=args, headless=True,
        channel="chromium" if INSTALLED else None, viewport=dict(width=1360, height=768))


errors = []
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmpdir:
    tmp = Path(tmpdir)
    if INSTALLED:
        ext = sync_extension(tmp, "old", "1.0.3")
        previous = browser(p, tmp, ext)
        open_page(previous).wait_for_selector("body[data-old=yes]")
        previous.close()
    ctx = browser(p, tmp, sync_extension(tmp, "new", "1.0.4"))
    page = open_page(ctx)
    page.set_default_timeout(3300)
    press = page.keyboard.press
    focus = page.locator("[data-reytv-focus]")

    def check(value):
        try:
            page.wait_for_function("""v=>{const el=document.querySelector('[data-reytv-focus]');
                return el&&(el.pathname===v||el.textContent===v)}""", arg=value)
        except Exception:
            print("Esperaba", value, "Foco", focus.all_text_contents(), errors)
            raise
        assert focus.count() == 1

    def step(direction, value):
        press("Arrow"+direction)
        check(value)

    press("F6")
    check("/title/0-0")
    for expected in ["1.0.4", "1360 × 768", "6 filas", "47 tarjetas", "posición 1"]:
        assert expected in page.inner_text("body"), expected
    press("Escape")
    step("Right", "/title/0-1")
    boxes = [el.bounding_box() for el in page.locator(".native").first.locator("a").all()]
    assert abs(boxes[0]["x"] - 40) < 1 and abs(boxes[4]["x"] + boxes[4]["width"] - 1320) < 1
    assert abs(boxes[0]["width"] - 243) < 1 and abs(boxes[0]["height"] - 137) < 1
    if "--capture" in sys.argv:
        page.screenshot(path=str(ROOT / "docs/netflix-tv-1360.jpg"), quality=90)
    step("Up", "Más información")
    press("ArrowUp")
    assert focus.evaluate("e=>!!e.closest('header')")
    for _ in range(8):
        press("ArrowLeft")
    check("Inicio")
    for text in ["Series", "Películas", "Juegos", "Novedades populares", "Mi Netflix", "Buscar", "Perfil"]:
        step("Right", text)
    focus.evaluate("""el=>{
        el.className='account-dropdown-button';
        el.onmouseover=()=>el.insertAdjacentHTML('afterend',
          '<div role="menu" style="position:fixed;right:30px;background:black"><button>Idioma</button><button>Ayuda</button></div>');
        el.onmouseout=()=>document.querySelector('[role=menu]')?.remove();
    }""")
    press("Enter")
    check("Idioma")
    step("Right", "Ayuda")
    press("Escape")
    check("Perfil")
    press("ArrowDown")
    step("Down", "/title/0-1")
    for i in range(2, 10):
        step("Right", f"/title/0-{i}")
    step("Right", "/title/0-9")
    press("F6")
    assert "extremo de la fila" in page.inner_text("body")
    for i in range(8, 3, -1):
        step("Left", f"/title/0-{i}")
    step("Down", "/title/1-0")
    for row in [1, 2]:
        for i in range(1, 6):
            step("Right", f"/title/{row}-{i}")
        step("Left", f"/title/{row}-4")
        if row == 1:
            press("ArrowLeft")
            for _ in range(3):
                press("ArrowLeft")
            step("Down", "/title/2-0")
    step("Down", "/title/3-1")
    step("Down", "/title/4-4")
    assert focus.bounding_box()["y"] < 650 and page.evaluate("scrollY>0")
    step("Up", "/title/3-1")
    step("Up", "/title/2-4")
    press("ArrowRight")
    press("ArrowRight")
    check("/title/2-6")
    press("Enter")
    assert page.locator("body").get_attribute("data-clicked") == "/title/2-6"
    page.evaluate("""()=>document.body.insertAdjacentHTML('beforeend',
        '<div role="dialog"><button>Ficha</button><button>Cerrar</button></div>')""")
    step("Right", "Cerrar")
    page.locator('[role=dialog]').evaluate("e=>e.remove()")
    page.locator("input").focus()
    page.keyboard.type("abc")
    press("ArrowLeft")
    assert page.locator("input").evaluate("e=>e.selectionStart") == 2
    page.evaluate("document.activeElement.blur(); history.pushState({},'', '/watch/1')")
    page.wait_for_function("!document.querySelector('[data-reytv-tv],[data-reytv-focus],[data-reytv-native]')")
    press("ArrowRight")
    assert not focus.count()
    page.close()
    # Sin destacado, la primera fila se conecta directamente al menú.
    for width,height in [(1280,720),(1920,1080)]:
        page = open_page(ctx)
        page.set_viewport_size({"width":width, "height":height})
        page.locator(".billboard").evaluate("e=>e.remove()")
        page.locator(".native").first.evaluate("""e=>e.querySelectorAll('a').forEach((a,i)=>{
          a.parentElement.tabIndex=-1;
          a.href='/browse?jbv='+i;
        })""")
        press = page.keyboard.press
        focus = page.locator("[data-reytv-focus]")
        step("Right", "Norte")
        press("ArrowUp")
        assert focus.evaluate("e=>!!e.closest('header')")
        step("Down", "Norte")
        for name in ["El viaje", "Planeta rojo", "Océano", "La isla"]:
            step("Right", name)
        assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
        # Un control de Netflix sin respuesta no debe bloquear la fila.
        step("Down", "/title/1-4")
        page.locator(".handleNext").first.evaluate("e=>e.onclick=()=>{}")
        press("ArrowRight")
        page.wait_for_timeout(1600)
        press("F6")
        assert "sin títulos nuevos" in page.inner_text("body")
        step("Left", "/title/1-3")
        page.mouse.click(10,10)
        assert not focus.count()
        page.close()
    assert not errors, errors
    check_catalogue(ctx, INSTALLED)
    if INSTALLED: check_sidebar(ctx)
    ctx.close()
print("Netflix TV 1360 × 768 OK", "MV3 y reinicio" if INSTALLED else "scripts")
