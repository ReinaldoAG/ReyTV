"""Recorridos de ReyTV sobre un DOM local, sin solicitudes reales a YouTube."""
from pathlib import Path
import base64
import io
import wave
from urllib.parse import parse_qs, urlsplit

BASE = 'https://www.youtube.com'
EXT = Path(__file__).resolve().parents[1] / "experience"
HTML = """<!doctype html><html lang="es"><meta charset="utf-8">
<script>window.coveredAtStart=!!document.getElementById('reytv-loading')</script>
<style>
body{margin:0}ytd-app,ytd-browse,ytd-video-renderer,ytd-rich-item-renderer,
yt-lockup-view-model,ytd-continuation-item-renderer {display:block}
html,body,div{background:transparent;color:black;font-size:10px}
body{background:white}
ytd-app::before{content:"Buscar · Crear";position:fixed;inset:0;z-index:2020;background:inherit}
ytd-video-renderer,ytd-rich-item-renderer{height:115px}
[hidden]{display:none!important}
#movie_player{width:500px;height:280px}
</style><body>
<ytd-app><ytd-browse id="feed"></ytd-browse></ytd-app>
<script>
const feed=document.getElementById('feed');
const art='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%2290%22%3E%3Crect width=%22160%22 height=%2290%22 fill=%22%23557abb%22/%3E%3C/svg%3E';
function card(n) {
  const el=document.createElement(n%2?'ytd-video-renderer':'ytd-rich-item-renderer');
  const url='/watch?v=video'+n;
  el.innerHTML=n%2?
    `<a id="thumbnail" href="${url}"><img src="${art}"><span id="time-status">1:23</span></a>
    <a id="video-title" href="${url}">Paisaje ${n}</a>
    <ytd-channel-name><a href="/@rey">Canal de viajes</a></ytd-channel-name>
    <div id="metadata-line"><span>231 vistas</span><span>hace 1 día</span></div>`:
    `<yt-lockup-view-model><a class="yt-lockup-view-model__content-image" href="${url}">
    <img src="${art}"><span class="yt-badge-shape__text">42:41</span></a>
    <h3><a class="yt-lockup-metadata-view-model__title" href="${url}">Océano ${n}</a></h3>
    <a href="/@animal">Canal azul</a></yt-lockup-view-model>`;
  return el;
}
function playback() {
  feed.hidden=true;
  const player=document.createElement('div');
  player.id='movie_player';
  player.tabIndex=0;
  player.innerHTML='<div class="html5-video-container"><video class="html5-main-video"></video></div><button class="ytp-play-button" onclick="this.dataset.toggled=1">Pausa</button>';
  document.body.append(player);
}
if(location.pathname==='/watch')playback();
else if(!location.search.includes('empty')){
  for(let i=0;i<14;i++)feed.append(card(i));
  feed.append(card(2));
  const hidden=card(99);hidden.hidden=true;feed.append(hidden);
  const ad=card(90);ad.querySelectorAll('a').forEach(a=>a.href='https://example.org/watch?v=wrong');feed.append(ad);
  const sentinel=document.createElement('ytd-continuation-item-renderer');
  sentinel.textContent='Más videos';feed.append(sentinel);
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="/watch"]');
 if(!a || location.pathname==='/results')return;
 e.preventDefault();history.pushState({},'',a.href);playback();
 document.dispatchEvent(new Event('yt-navigate-finish'));
});
onpopstate=()=>{
 if(location.pathname==='/watch')return;
 document.querySelector('#movie_player')?.remove();
 feed.hidden=false;
 feed.prepend(card(30));
 document.dispatchEvent(new Event('yt-navigate-finish'));
};
</script></body></html>"""


def check_youtube(context, installed):
    for width, height in [(1360,768), (1920,945)]:
        errors = []
        page = context.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_viewport_size(dict(width=width,height=height))
        page.set_default_timeout(6500)
        page.route('**/*',lambda r: r.fulfill(body=HTML,content_type="text/html")
                   if r.request.resource_type=='document' else r.abort())
        if not installed:
            source = '\n'.join((EXT/s).read_text() for s in ('youtube.js','catalog.js'))
            page.add_init_script('addEventListener("DOMContentLoaded",()=>{'+source+'\n})')
        press = page.keyboard.press
        host = page.locator('#reytv-youtube')
        def selected(n):
            el=host.locator(f'.card[data-video="video{n}"][data-focus]')
            el.wait_for()
            rect=el.bounding_box()
            assert rect['y']>8 and rect['y']+rect['height']<height,rect
            return rect
        def action(name):
            host.locator(f'button[data-focus][data-key="{name}"]').wait_for()

        page.goto(BASE+'/')
        first=selected(0)
        if installed:
            assert page.evaluate('coveredAtStart')
        assert not host.locator('header,.search,nav span,nav kbd').count()
        assert host.locator('nav').bounding_box()['width']<width*.08
        assert not page.locator('#reytv-loading').count()
        # La página clara y su barra fija nunca deben verse detrás del catálogo.
        surface=host.locator('.surface')
        assert surface.bounding_box()==dict(x=0,y=0,width=width,height=height)
        assert surface.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(14, 14, 17)'
        def capture():
            return page.screenshot(animations='disabled',clip=dict(x=0,y=0,width=width,height=height))
        page.wait_for_function("document.querySelector('#reytv-youtube').shadowRoot.querySelector('img[src]')")
        page.evaluate("Promise.all([...document.querySelector('#reytv-youtube').shadowRoot.querySelectorAll('img[src]')].map(i=>{i.loading='eager';return i.decode()}))")
        light=capture()
        page.add_style_tag(content='body,ytd-app::before{background:#ff00ff!important}')
        assert capture()==light, 'Se transparenta la página de YouTube'
        assert host.locator('.card').count()==14
        assert host.locator('.card').first.locator('.badge').inner_text()=='42:41'
        assert 'Canal de viajes' in host.locator('.card').nth(1).inner_text()
        assert '231 vistas' in host.locator('.card').nth(1).inner_text()
        assert host.locator('.card').nth(3).bounding_box()['y']==first['y']
        assert host.locator('.card').nth(4).bounding_box()['x']==first['x']
        for _ in range(3):
            press('ArrowRight')
        x=selected(3)['x']
        press('ArrowDown')
        assert selected(7)['x']==x
        press('ArrowDown')
        selected(11)
        press('ArrowDown')
        selected(13)
        press('ArrowUp')
        assert selected(11)['x']==x
        page.evaluate("feed.append(card(14),card(15))")
        host.locator('.card[data-video=video15]').wait_for()
        selected(11)
        press('Enter')
        page.wait_for_url('**/watch?v=video11')
        host.wait_for(state='detached')
        player=page.locator('html[data-reytv-watch] #movie_player')
        player.wait_for()
        box=player.bounding_box()
        assert box==dict(x=0,y=0,width=width,height=height),box
        panel=page.locator('#reytv-panel')
        page.evaluate("""()=>{
          const side=document.createElement('div');side.id='related';
          side.innerHTML='<div id="description">Una aventura</div><ytd-comments><ytd-comment-thread-renderer><span id="author-text">Rei</span><span id="content-text">Gran video</span></ytd-comment-thread-renderer></ytd-comments>';
          side.append(card(81),card(82));document.body.append(side)
        }""")
        page.evaluate("""()=>{window.volumeKeys=[];
          document.addEventListener('keydown',e=>{if(!e.defaultPrevented)volumeKeys.push(e.key)})}""")
        press('ArrowUp')
        press('ArrowDown')
        assert not panel.count() and page.evaluate('volumeKeys')==['ArrowUp','ArrowDown']
        press('4')
        assert 'Paisaje 81' in panel.locator('.active').inner_text()
        press('ArrowDown')
        assert 'Océano 82' in panel.locator('.active').inner_text()
        press('ArrowRight')
        assert 'Una aventura' in panel.locator('.list').inner_text()
        press('3')
        assert 'Gran video' in panel.locator('.list').inner_text()
        press('Escape')
        assert not panel.count() and player.is_visible()
        page.evaluate('document.querySelector("#related").remove()')
        press('Enter')
        page.locator('[data-toggled]').wait_for()
        press('Escape')
        selected(11)
        assert host.locator('[data-focus]').get_attribute('data-index')=='12'
        press('ArrowLeft')
        host.locator('[data-nav="0"][data-focus]').wait_for()
        press('ArrowRight')
        selected(11)
        press('F6')
        host.wait_for(state='detached')
        press('F6')
        selected(11)
        page.evaluate("""()=>{const d=document.createElement('div');d.setAttribute('role','dialog');
            d.innerHTML='<input type=password>';document.body.append(d);d.firstChild.focus()}""")
        host.wait_for(state='detached')
        page.locator('input').fill('ab')
        press('ArrowLeft')
        assert page.locator('input').evaluate('e=>e.selectionStart')==1
        page.evaluate("document.querySelector('[role=dialog]').remove()")
        selected(11)
        page.goto(BASE+'/?empty')
        host.locator('.blank [data-focus]').wait_for()
        press('Enter')
        action('Q')
        press('ArrowRight')
        press('Enter')
        press('ArrowUp')
        press('Enter')
        assert host.locator('output').inner_text()=='w2'
        for _ in range(5):
            press('ArrowDown')
        action('Limpiar')
        press('Enter')
        assert not host.locator('output').inner_text()
        press('ArrowUp')
        press('Enter')
        press('ArrowDown')
        for _ in range(3):
            press('ArrowRight')
        action('Buscar')
        press('Enter')
        page.wait_for_url('**/results?*')
        assert parse_qs(urlsplit(page.url).query)['search_query']==['é']
        selected(0)
        press('ArrowUp')
        press('Enter')
        press('Escape')
        host.locator('[data-nav="1"][data-focus]').wait_for()
        press('ArrowRight')
        selected(0)
        press('ArrowDown')
        press('ArrowRight')
        selected(5)
        # Este enlace realiza una carga completa, no una navegación SPA.
        press('Enter')
        page.wait_for_url('**/watch?v=video5')
        # El reproductor fijo ocupa la pantalla aunque el documento esté vacío.
        player.wait_for()
        assert player.bounding_box()==dict(x=0,y=0,width=width,height=height)
        if installed:
            assert page.evaluate('coveredAtStart')
        # Usar una línea de tiempo nativa que sea compartida entre la página y MV3.
        data=io.BytesIO()
        with wave.open(data,'wb') as audio:
            audio.setparams((1,1,8000,0,'NONE','NONE'))
            audio.writeframes(bytes([128])*8000*100)
        page.evaluate("""src=>new Promise((resolve,reject)=>{
            const v=document.querySelector('video');
            v.onerror=()=>reject(Error(v.error.message));
            v.onloadedmetadata=()=>{v.currentTime=83};
            v.onseeked=()=>resolve(v.currentTime);
            v.src=src;
        })""",'data:audio/wav;base64,'+base64.b64encode(data.getvalue()).decode())
        saved=page.evaluate("JSON.parse(localStorage.getItem('reytv.youtube.last.v1'))")
        assert saved and saved['seconds']==83 and saved['id']=='video5',saved
        press('Backspace')
        selected(5)
        press('Escape')
        host.locator('[data-nav="1"][data-focus]').wait_for()
        for section in ['subscriptions','history','you']:
            press('ArrowDown')
            press('Enter')
            page.wait_for_url('**/feed/'+section)
            selected(0)
            if installed:
                assert page.evaluate('coveredAtStart')
            assert not page.locator('#reytv-loading').count()
            press('ArrowLeft')
        press('ArrowUp')
        press('ArrowUp')
        press('ArrowUp')
        press('Enter')
        action('Q')
        page.keyboard.type('mar & sol')
        press('Enter')
        page.wait_for_url('**/results?*')
        assert parse_qs(urlsplit(page.url).query)['search_query']==['mar & sol']
        selected(0)
        page.evaluate("""localStorage.setItem('reytv.youtube.controls.v1', JSON.stringify(['0','8','7','6']))""")
        page.goto(BASE+'/')
        selected(5)
        assert '01:23' in host.locator('.card').first.locator('.resume').inner_text()
        press('ArrowLeft')
        for _ in range(5):
            press('ArrowDown')
        press('Enter')
        panel.locator('h2').wait_for()
        assert panel.locator('.list b').all_inner_texts()==['0','8','7','6','4']
        press('Enter')
        press('r')
        assert panel.locator('.active b').inner_text()=='r'
        for _ in range(4):
            press('ArrowDown')
        press('Enter')
        press('5')
        assert panel.locator('.list b').all_inner_texts()==['r','8','7','6','5']
        press('Escape')
        page.reload()
        host.locator('.resume').wait_for()
        press('r')
        page.wait_for_url('**/watch?v=video5&t=83s')
        player.wait_for()
        press('7')
        assert panel.locator('h2').inner_text()=='Descripción'
        press('5')
        assert not panel.count()
        press('5')
        assert panel.locator('h2').inner_text()=='Descripción'
        press('Escape')
        page.evaluate('localStorage.clear()')
        page.goto(BASE+'/watch?v=direct')
        page.locator('#movie_player').wait_for()
        assert not host.count() and not page.locator('[data-reytv-watch]').count()
        page.evaluate("""dispatchEvent(new KeyboardEvent('keydown',{key:'F4',shiftKey:true}))""")
        assert page.url.endswith('watch?v=direct')
        press('Shift+F4')
        page.wait_for_url('http://127.0.0.1:18763/index.html?tv=1&home=1')
        assert not errors,errors
        page.close()
    print("YouTube TV: catálogo, volumen nativo, migración 0/8/7/6, panel reasignado, Home, regreso SPA y carga completa OK")
