"""Recorridos del catálogo Shadow DOM con una ficha local de carga diferida."""
from pathlib import Path

HTML = """<!doctype html><html lang="es"><meta charset="utf-8">
<style>
body{margin:0}a img{width:120px}
[role=dialog]{position:fixed;inset:5%;overflow:auto;background:#222;color:#fff}
</style><body>
<script>
const art = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22320%22 height=%22180%22%3E%3Crect fill=%22%23675068%22 width=%22320%22 height=%22180%22/%3E%3C/svg%3E';
function episodes(n) {
  document.getElementById('episodes').innerHTML =
    '<div class="titleCardList--container" role="button" onclick="watch('+n+')">'+
    '<span class="titleCard-title_text">Capítulo de la temporada '+n+'</span><p>Sinopsis</p></div>';
}
function watch(n) {
  document.querySelector('[role=dialog]')?.remove();
  history.pushState({},'', '/watch/'+n);
}
function show(id) {
  history.pushState({},'', '/browse?jbv='+id);
  const view = document.createElement('div');
  view.setAttribute('role','dialog');
  view.setAttribute('aria-modal','true');
  document.body.append(view);
  if (id===2) { view.innerHTML='<input type=password>';view.firstChild.focus();return; }
  setTimeout(()=>{
    view.innerHTML = `
      <button class="previewModal--close" aria-label="Cerrar" onclick="history.back()">×</button>
      <div class="previewModal--detailsMetadata-left">
      <span class="year">2025</span><span class="duration">7 temporadas</span>
      <p>Un relato de ciencia ficción.</p></div>
      <div role="progressbar" aria-valuenow="2" aria-valuemax="90"></div>
      <div class="progress-summary">2 de 90 min</div>
      <button data-uia="play-button" onclick="watch(99)">Reanudar</button>
      <button aria-label="Añadir a Mi lista" onclick="this.setAttribute('aria-label','Quitar de Mi lista')">+</button>
      <div class="episodeSelector">
        <button class="dropdown-toggle" aria-expanded="false">Temporada 7</button>
        <ul class="dropdown-menu" hidden><li role="option">Temporada 7</li><li role="option">Temporada 6</li></ul>
        <div id="episodes"></div>
      </div>`;
    const btn=view.querySelector('.dropdown-toggle'),menu=view.querySelector('ul');
    btn.onclick=()=>{menu.hidden=!menu.hidden;btn.setAttribute('aria-expanded',String(!menu.hidden))};
    menu.onclick=e=>{btn.textContent=e.target.textContent;btn.click();episodes(btn.textContent.slice(-1))};
    episodes(7);
  },120);
}
addEventListener('popstate',()=>document.querySelector('[role=dialog]')?.remove());
[12,11,2,9,8,4].forEach((length,i)=>{
  const row = document.createElement('section');
  row.dataset.uia='carousel-row-section-'+i;
  row.innerHTML='<h2>Selección '+i+'</h2>';
  for (let j=0;j<length;j++){
    const id = i*100+j;
    const a = document.createElement('a');
    a.dataset.uia = j===7 ? 'progress-card' : 'standard-card';
    const img = document.createElement('img');
    img.alt = id===7 ? 'Serie de prueba' : 'Título '+id;
    img.src=art;
    a.append(img);
    a.href=id===1 ? '/watch/1' : '/browse?jbv='+id;
    a.onclick=e=>{e.preventDefault();if(id===1)watch(id);else show(id)};
    row.append(a);
  }
  document.body.append(row);
});
</script></body></html>"""


def check_catalogue(context, installed):
    errors = []
    for width, height in [(1360, 768), (1920, 945)]:
        page = context.new_page()
        page.set_default_timeout(5000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda route: route.fulfill(body=HTML, content_type="text/html"))
        page.set_viewport_size({"width": width, "height": height})
        page.goto("https://www.netflix.com/browse")
        if not installed:
            for file in ("netflix.js", "catalog.js"):
                page.add_script_tag(path=str(Path(__file__).resolve().parents[1] / "experience" / file))
        press = page.keyboard.press
        host = page.locator("#reytv-native-catalog")
        host.wait_for()
        def selected(i,j):
            el = host.locator(f'[data-selected][data-r="{i}"][data-c="{j}"]')
            el.wait_for()
            box = el.locator(".cover").bounding_box()
            assert box["x"] > 8 and box["x"] + box["width"] < width-8
            assert box["y"] > host.locator("header").bounding_box()["height"]+7
            assert box["y"] + box["height"] < height-7
            return box["x"]

        def action(name):
            host.locator(f'.sheet [data-selected][data-key="{name}"]').wait_for()

        def visible_rows():
            return host.locator(".strip").evaluate_all(
                "rows=>rows.map(row=>Array.from(row.querySelectorAll('.card'),b=>b.dataset.c))")

        selected(0,0)
        first = host.locator(".strip").first
        assert first.locator(".prev").is_hidden() and first.locator(".next").is_visible()
        arrow = first.locator(".next").bounding_box()
        cover = first.locator(".cover").last.bounding_box()
        assert arrow["x"] >= cover["x"] + cover["width"] + 6
        assert abs(arrow["y"] + arrow["height"]/2 - cover["y"] - cover["height"]/2) < 2
        for _ in range(7):
            press("ArrowRight")
        x = selected(0,7)
        expected = visible_rows()
        assert expected[0] == list("34567") and expected[1] == list("01234")
        for key,i,j in [("Down",1,4), ("Down",2,1), ("Down",3,4), ("Up",2,1),
                        ("Up",1,4), ("Up",0,7)]:
            press("Arrow"+key)
            actual_x = selected(i,j)
            assert i == 2 or abs(actual_x-x) < 1
            assert visible_rows() == expected
        assert host.locator("main").evaluate("e=>e.scrollTop") == 0
        press("ArrowDown")
        press("ArrowRight")
        press("ArrowRight")
        press("ArrowLeft")
        saved = visible_rows()
        press("ArrowUp")
        selected(0,6)
        press("ArrowDown")
        selected(1,5)
        assert visible_rows() == saved
        press("ArrowUp")
        press("ArrowRight")
        press("Enter")
        action("play")
        assert host.locator(".summary").inner_text() == "Un relato de ciencia ficción."
        assert host.locator(".progress").inner_text() == "2 de 90 min"
        assert host.locator(".sheet h1").inner_text() == "Serie de prueba"
        press("ArrowRight")
        press("ArrowRight")
        action("list")
        press("Enter")
        host.get_by_text("✓ Mi lista").wait_for()
        press("ArrowDown")
        action("season")
        press("Enter")
        action("choice-0")
        press("ArrowDown")
        press("Enter")
        host.get_by_text("Capítulo de la temporada 6").wait_for()
        press("ArrowDown")
        action("episode-0")
        press("Enter")
        page.wait_for_url("**/watch/6")
        host.wait_for(state="detached")
        page.go_back()
        page.go_back()
        selected(0,7)
        assert visible_rows() == saved
        press("Enter")
        action("play")
        press("Escape")
        selected(0,7)
        assert visible_rows() == saved
        press("Enter")
        action("play")
        press("Enter")
        page.wait_for_url("**/watch/99")
        host.wait_for(state="detached")
        page.go_back()
        page.go_back()
        selected(0,7)
        first.locator(".next").click()
        assert first.locator(".next").is_hidden() and first.locator(".prev").is_visible()
        first.locator(".prev").click()
        first.locator(".prev").click()
        assert visible_rows()[0] == list("01234")
        first.locator('[data-c="1"]').click()
        action("play")
        assert page.url.endswith("/browse")
        press("Escape")
        selected(0,1)
        press("ArrowRight")
        press("Enter")
        host.wait_for(state="detached")
        page.locator("input").fill("ab")
        press("ArrowLeft")
        assert page.locator("input").evaluate("el=>el.selectionStart") == 1
        page.close()
    assert not errors, errors
    print("Catálogo TV, columnas visibles, ficha, episodios, regreso y PIN OK")


def check_sidebar(context):
    from urllib.parse import urlsplit,parse_qs
    # Secciones con enlaces del encabezado real, resultados sin carruseles
    # y navegación de documento completo. Sin cuenta ni peticiones externas.
    links='<header><a href="/browse/genre/83?src=menu">Series</a><a href="/browse/my-list">Mi lista</a></header>'
    grid=HTML[:HTML.index('[12,11,2,9,8,4]')]+"""
    const results=document.createElement('main');
    document.body.append(results);
    for(let i=0;i<13;i++){
      const a=document.createElement('a');
      a.className='title-card';
      a.href='/watch/'+(500+i);
      a.innerHTML='<img alt="Resultado '+i+'" src="'+art+'">';
      results.append(a);
    }
    </script></body></html>"""
    def serve(route):
        url=urlsplit(route.request.url)
        html=HTML if url.path=='/browse' else grid
        if url.query=='q=nada':
            html='<html><body><main></main></body></html>'
        route.fulfill(body=html.replace('<body>','<body>'+links),content_type='text/html; charset=utf-8')

    for width,height in [(1360,768),(1920,945)]:
        errors=[]
        page=context.new_page()
        page.set_viewport_size({'width':width,'height':height})
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(5500)
        page.route('**/*',serve)
        host=page.locator('#reytv-native-catalog')
        def keys(*values):
            for key in values:
                page.keyboard.press(key)
        def rail(i):
            host.locator(f'.nav-item[data-nav="{i}"][data-selected] .tag').wait_for()
        def card(i,j):
            host.locator(f'.card[data-selected][data-r="{i}"][data-c="{j}"]').wait_for()
        page.goto('https://www.netflix.com/browse')
        card(0,0)
        assert host.locator('nav').bounding_box()['width'] < width*.08
        assert host.locator('nav .tag:visible').count()==0
        keys('ArrowLeft')
        rail(0)
        keys('ArrowRight',*['ArrowRight']*7)
        card(0,7)
        keys('ArrowUp','ArrowDown')
        rail(1)
        keys('Enter')
        host.locator('.pad [data-selected][data-key="Q"]').wait_for()
        assert host.locator('[data-key="Ñ"]').is_visible()
        keys('ArrowRight','Enter')
        assert host.locator('output').inner_text()=='w'
        keys('Escape','ArrowRight')
        card(0,7)
        keys('Escape',*['ArrowDown']*4,'Enter')
        page.wait_for_url('**/browse/my-list')
        card(0,0)
        assert host.locator('header').inner_text()=='Mi lista'
        assert host.locator('.card').count()==13
        keys('ArrowRight','ArrowRight','ArrowDown','ArrowDown')
        card(2,2)
        keys('Enter')
        host.locator('.sheet [data-selected][data-key=play]').wait_for()
        keys('Escape')
        card(2,2)
        keys('Escape','ArrowUp','Enter')
        page.wait_for_url('**/browse/genre/34399')
        card(0,0)
        keys('ArrowLeft','ArrowUp','Enter')
        page.wait_for_url('**/browse/genre/83?src=menu')
        card(0,0)
        keys('ArrowLeft','ArrowUp','Enter')
        host.locator('.pad').wait_for()
        # Introducir una vocal acentuada exclusivamente con el mando.
        keys('ArrowDown','ArrowDown','ArrowDown','Enter','ArrowDown','ArrowRight','ArrowRight','ArrowRight','Enter')
        page.wait_for_url('**/search?q=*')
        assert parse_qs(urlsplit(page.url).query)['q']==['á'],page.url
        card(0,0)
        keys('Escape','Escape')
        page.wait_for_url('**/browse')
        card(0,7)
        keys('/')
        host.locator('.pad').wait_for()
        page.keyboard.type('nada')
        keys('Enter')
        page.wait_for_url('**/search?q=nada')
        rail(1)
        keys('ArrowUp','Enter')
        page.wait_for_url('**/browse')
        card(0,7)
        assert not errors,errors
        page.close()
    print('Netflix lateral: teclado, búsqueda vacía, Mi lista, películas, series y posición recuperada OK')
