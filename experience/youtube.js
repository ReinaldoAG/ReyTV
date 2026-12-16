// La navegación espacial de catalog.js sigue disponible para páginas antiguas.
const catalog = {
  route: /^\/(?:$|results\/?$|feed\/(?:subscriptions|trending|history|you|library)\/?$)/,
  links: 'ytd-rich-item-renderer a#thumbnail[href^="/watch"], ytd-video-renderer a#thumbnail[href^="/watch"]'
};

(() => {
  'use strict';
  const sections = [
    ['Inicio', '/', 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],
    ['Buscar', null, 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6'],
    ['Suscripciones', '/feed/subscriptions', 'M7 2h10M5 5h14M2 8h20v13H2Zm8 4 5 2.5-5 2.5Z'],
    ['Historial', '/feed/history', 'M3 10a9 9 0 1 1 1 7M2 5v6h6m4-4v6l4 2'],
    ['Biblioteca', '/feed/you', 'M2 6v15h16M6 3h16v14H6Zm6 4 5 3-5 3Z'],
    ['YouTube web', null, 'M20 14v6H4V4h6m5 0h5v5m0-5L10 14']
  ];
  const CARD = ['ytd-rich-item-renderer','ytd-video-renderer','ytd-grid-video-renderer',
    'ytd-playlist-video-renderer','yt-lockup-view-model','.yt-lockup-view-model','.ytLockupViewModelHost'].join(',');
  const OMIT = '[hidden],[inert],ytd-ad-slot-renderer,ytd-promoted-video-renderer,ytd-reel-shelf-renderer,ytd-miniplayer';
  const EDIT = 'input,textarea,select,form,[role=textbox],[contenteditable=true],iframe';
  const ARROWS = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  const BACK = ['Escape','GoBack','BrowserBack','Backspace'];
  const HOST = 'reytv-youtube';
  const count = () => innerWidth < 780 ? 2 : innerWidth < 1050 ? 3 : 4;
  const text = el => el?.textContent?.replace(/\s+/g,' ').trim() || '';
  const query = () => new URLSearchParams(location.search).get('search_query') || '';
  const videoId = () => new URLSearchParams(location.search).get('v');
  const path = () => location.pathname.replace(/\/$/,'') || '/';
  const isFeed = () => catalog.route.test(location.pathname);
  const visible = el => !el.closest('[hidden],[aria-hidden=true],[inert]') &&
    el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
  function blocked() {
    return [...document.querySelectorAll('dialog[open],[aria-modal=true],[role=dialog],ytd-consent-bump-v2-lightbox,input[type=password]')]
      .some(visible);
  }
  function node(tag, cls, label) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (label) el.textContent = label;
    return el;
  }
  function button(cls, label, click) {
    const b = node('button',cls,label);
    b.type = 'button';
    b.tabIndex = -1;
    b.onclick = click;
    return b;
  }
  function icon(d) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const shape = document.createElementNS(ns,'path');
    shape.setAttribute('d',d);
    svg.append(shape);
    return svg;
  }

  // Aceptar tanto los resultados clásicos como las tarjetas modernas de Inicio.
  // Los datos salen del DOM de esta pestaña. Una miniatura y su título cuentan
  // como un solo destino, incluso en secciones repetidas o con carga diferida.
  function readCards() {
    const items = new Map();
    for (const card of document.querySelectorAll(CARD)) {
      if (card.closest(OMIT) || !card.getClientRects().length) continue;
      const titleLink = card.querySelector('a#video-title,a#video-title-link,a.yt-lockup-metadata-view-model__title,a.ytLockupMetadataViewModelTitle,h3 a[href*="/watch?"]');
      const link = card.querySelector('a#thumbnail[href*="/watch?"],a.yt-lockup-view-model__content-image[href*="/watch?"],a.ytLockupViewModelContentImage[href*="/watch?"]') ||
        titleLink || card.querySelector('a[href*="/watch?"]');
      if (!link || link.origin !== location.origin || link.pathname !== '/watch') continue;
      const id = new URL(link.href).searchParams.get('v');
      if (!id || !/^[\w-]{1,80}$/.test(id) || items.has(id)) continue;
      const title = text(titleLink) || titleLink?.title || text(card.querySelector('#video-title,h3')) ||
        link.title || link.getAttribute('aria-label');
      if (!title) continue;
      const thumb = link.querySelector('img') || card.querySelector('ytd-thumbnail img,yt-thumbnail-view-model img,.ytThumbnailViewModelImage img');
      const src = thumb?.currentSrc || thumb?.getAttribute('src') || thumb?.getAttribute('data-thumb') || '';
      const channel = text(card.querySelector('ytd-channel-name a,#channel-name a')) ||
        text(card.querySelector('a[href^="/@"],a[href^="/channel/"]')) ||
        text(card.querySelector('#channel-name,.yt-content-metadata-view-model__metadata-row,.ytContentMetadataViewModelMetadataRow'));
      const info = [...card.querySelectorAll('#metadata-line > span,.yt-content-metadata-view-model__metadata-row:last-child .yt-core-attributed-string,.ytContentMetadataViewModelMetadataRow:last-child .ytContentMetadataViewModelMetadataText')]
        .map(text).filter(t => t && t !== channel && t !== '•').slice(0,2);
      const badge = text(card.querySelector('ytd-thumbnail-overlay-time-status-renderer #text,.yt-badge-shape__text,.ytBadgeShapeBadgeText,#time-status,#duration')) || text(link);
      const duration = badge.match(/\b(?:\d+:)?\d{1,2}:\d{2}\b/)?.[0] || (/^(en vivo|live|en directo)$/i.test(badge) ? 'EN VIVO' : '');
      const progress = card.querySelector('ytd-thumbnail-overlay-resume-playback-renderer #progress,.ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment');
      const percent = progress?.style.width.endsWith('%') ? Math.min(100,parseFloat(progress.style.width)) : 0;
      items.set(id, {id,link,title,channel,info:[...new Set(info)].join(' · '),duration,percent,
        src:/^https:\/\/([^/]+\.)?(ytimg\.com|ggpht\.com)\//i.test(src) || /^data:image\/(png|jpeg|webp|svg\+xml)/i.test(src) ? src : ''});
    }
    return [...items.values()];
  }

  const css = `
    /* La página puede aplicar su reset al host. Pintar todo el catálogo
       dentro del árbol aislado, con un color opaco incluso sin degradado. */
    :host{all:initial!important;position:fixed!important;inset:0!important;z-index:2147483646!important;
      display:block!important;isolation:isolate!important;background-color:#0e0e11!important}
    .surface{position:absolute;inset:0;display:flex;overflow:hidden;
      --pad:clamp(26px,3.3vw,115px);--top:clamp(70px,12vh,190px);--gap:clamp(16px,1.42vw,56px);
      color:#f8f8fa;background-color:#0e0e11;
      background-image:radial-gradient(ellipse 60% 70% at 100% 0,#191416,#0e0e11);
      font:500 clamp(15px,1.23vw,44px)/1.3 Arial,sans-serif;direction:ltr;color-scheme:dark}
    *{box-sizing:border-box} [hidden]{display:none!important}
    button{cursor:pointer;color:inherit;background:none;border:0;outline:none;text-align:left;padding:0;font:inherit}
    svg{width:1.35em;height:1.35em;fill:none;stroke:currentColor;stroke-width:1.85;stroke-linejoin:round;stroke-linecap:round;flex:none}
    button:disabled{cursor:default}
    nav{flex:none;width:clamp(188px,17.25vw,640px);padding:0 1.3vw 4vh 2.35vw;
      display:flex;flex-direction:column;background:#101013;border-right:1px solid #ffffff0c;overflow:auto;scrollbar-width:none}
    .logo{display:flex;align-items:center;gap:.27em;font-size:1.56em;font-weight:800;letter-spacing:-.068em;
      flex:none;height:var(--top);padding-left:.38em;margin-bottom:2.1vh}
    .logo i{display:grid;place-items:center;background:#ff0033;width:1.38em;height:.96em;border-radius:.29em}
    .logo i::before{content:"";border-left:.43em solid white;border-top:.25em solid transparent;border-bottom:.25em solid transparent;margin-left:.09em}
    .nav{display:flex;align-items:center;gap:.83em;color:#c3c3c9;min-height:clamp(44px,6.65vh,140px);
      font-size:1.01em;letter-spacing:-.018em;padding:0 .8em;margin-bottom:.42em;border-radius:.7em}
    .nav[data-nav="3"]{margin-top:2vh}
    .nav:last-child{margin-top:auto;font-size:.9em;color:#aaaab3}
    .nav kbd{font:inherit;font-size:.8em;border:1px solid #8888;border-radius:.34em;padding:.08em .3em;margin-left:auto}
    .nav[aria-current]{background:#2b2b30;color:white;font-weight:600}
    .nav[aria-current] svg{color:#ff3655}
    .nav:hover,.key:hover,.search:hover,.plain:hover{background:#36363d}
    button:not(.card)[data-focus]{background:#fff;color:#111116;box-shadow:0 2px 14px #0003}
    .nav[data-focus] svg{color:inherit}
    main{flex:1;display:flex;flex-direction:column;min-width:0}
    header{height:var(--top);flex:none;display:flex;align-items:center;justify-content:space-between;
      padding:0 var(--pad) 0 2.25vw;gap:1em}
    h1,h2,p{margin:0}
    h1{font-size:1.64em;letter-spacing:-.036em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .search,.plain{display:flex;align-items:center;justify-content:center;gap:.7em;padding:.69em 1.28em;
      background:#ffffff12;border:1px solid #ffffff24;font-size:.96em;color:#eee;flex:none;border-radius:2em}
    .search svg{width:1.12em;height:1.12em}
    .pane{flex:1;min-height:0;padding:0 var(--pad) 4vh 2.25vw;overflow-y:auto;overflow-x:hidden;
      overscroll-behavior:contain;scrollbar-width:none;overflow-anchor:none}
    .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));column-gap:var(--gap);
      row-gap:clamp(21px,3.6vh,72px);padding-block:12px}
    .card{min-width:0;align-self:start;display:flex;flex-direction:column;gap:.5em}
    .cover{display:block;position:relative;width:100%;aspect-ratio:16/9;border-radius:.65em;
      background:linear-gradient(135deg,#32323a,#22222a);isolation:isolate}
    img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
    .badge{position:absolute;bottom:.49em;right:.48em;background:#070709e8;font-size:.78em;
      font-weight:650;line-height:1.4;padding:.08em .36em;border-radius:.32em;font-variant-numeric:tabular-nums}
    .live,.played{background:#f42243}
    .played{position:absolute;bottom:0;left:.42em;height:.22em;max-width:calc(100% - .84em);border-radius:.15em}
    .card:hover .cover{filter:brightness(1.12)}
    .card[data-focus] .cover{outline:clamp(3px,.25vw,8px) solid white;outline-offset:3px;box-shadow:0 .4em 1em #0007}
    .copy{width:100%;padding:.16em .1em 0}
    .title{font-weight:650;font-size:1em;letter-spacing:-.016em;line-height:1.22;height:2.44em;display:-webkit-box;
      -webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
    .author,.info{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.34;color:#b4b4be;font-size:.88em}
    .author{margin-top:.3em}
    .card[data-focus] .author{color:#f3f3f5}
    .blank{min-height:64vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1em;text-align:center}
    .blank h2{font-size:1.4em;letter-spacing:-.02em}
    .blank svg{width:2.5em;height:2.5em;color:#aaaab3}
    .dialog{position:absolute;inset:0;background:#09090ce8;display:grid;place-items:center;z-index:4;overscroll-behavior:contain}
    .pad{width:min(77vw,128vh);border-radius:1.25em;padding:1.55em 1.75em 1.8em;
      background:#1c1c21;border:1px solid #ffffff19;box-shadow:0 2em 6em #0009;max-height:96vh;overflow:auto;
      font-size:clamp(14px,min(1.45vw,2.6vh),48px)}
    .heading{display:flex;align-items:center;justify-content:space-between;gap:1em}
    .heading h2{letter-spacing:-.035em;font-size:1.28em}
    .heading .plain{font-size:.8em;padding:.5em 1em}
    output{margin:1em 0;display:block;padding:.7em 1em;white-space:nowrap;overflow:hidden;
      background:#0b0b0e;color:#fff;border:1px solid #ffffff28;border-radius:.5em;font-size:1.28em;min-height:2.75em}
    output::after{content:"";border-right:.11em solid #ff3352;margin-left:.1em}
    output:empty::before{content:"Buscar videos";color:#aba9b1}
    .keyrow{display:flex;gap:.47em;margin-top:.47em}
    .key{flex:1;min-width:0;display:grid;place-items:center;font-size:1.08em;font-weight:600;
      height:2.35em;background:#303036;border-radius:.5em;text-align:center}
    .keyrow:last-child .key{font-size:.97em;height:2.82em;margin-top:.24em}
    .key[data-key="Buscar"]{background:#de1234;color:white}
    .key[data-key="Buscar"][data-focus]{box-shadow:0 0 0 3px #ff3253}
    @media(max-width:1049px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.pad{width:90vw}}
    @media(max-width:779px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}
      nav{width:68px;padding-inline:10px}.nav{justify-content:center;padding:0}.nav span,.nav kbd,.logo span{display:none}
      .logo{padding:0;justify-content:center}.pad{width:96vw;padding:.8em}}
    @media(prefers-reduced-motion:no-preference){.dialog{animation:open .13s ease-out}
      .nav,.key,.search{transition:background-color .1s,color .1s}@keyframes open{from{opacity:.4}}}
  `;

  // Conservar la posición durante la navegación SPA y las cargas completas.
  // Solo seis marcadores de esta pestaña, sin términos de búsqueda ni títulos.
  const memoryKey = 'reytv.youtube.positions.v1';
  const watchKey = 'reytv.youtube.player.v1';
  const entryKey = () => window.navigation?.currentEntry?.key || path();
  function read(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }
  function write(key, value) {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify(value));
    } catch { /* Sin almacenamiento también funciona la vista de TV. */ }
  }
  let positions = read(memoryKey);
  if (!Array.isArray(positions)) positions = [];
  let launched = read(watchKey);
  let ui = null, web = false, playerStyle = null, focusedPlayer = null;
  const section = () => {
    if (path() === '/results') return 1;
    if (path() === '/feed/library') return 4;
    return Math.max(0,sections.findIndex(([,href]) => href === path()));
  };
  function remember() {
    if (!ui?.key || !ui.items[ui.index] || ui.pending) return;
    const item = ui.items[ui.index];
    const entry = {key:ui.key,id:item.id,index:ui.index,top:ui.pane.scrollTop};
    positions = [entry,...positions.filter(p => p?.key !== entry.key)].slice(0,6);
    write(memoryKey,positions);
  }
  function unmount() {
    if (!ui) return;
    remember();
    ui.host.remove();
    ui = null;
  }
  function focus(el) {
    if (!el) return;
    const old = ui.root.querySelector('[data-focus]');
    if (old !== el) {
      if (old) { old.removeAttribute('data-focus'); old.tabIndex = -1; }
      el.dataset.focus = '';
      el.tabIndex = 0;
    }
    if (ui.root.activeElement !== el) el.focus({preventScroll:true});
  }
  function reveal(view,el) {
    const box = el.getBoundingClientRect(), bounds = view.getBoundingClientRect();
    const margin = Math.max(11,innerWidth*.006);
    if (box.top < bounds.top + margin) view.scrollTop += box.top - bounds.top - margin;
    else if (box.bottom > bounds.bottom - margin) view.scrollTop += box.bottom - bounds.bottom + margin;
  }
  function selectArea(area) {
    ui.area = area;
    if (area === 'menu') {
      const b = ui.buttons[ui.menuIndex];
      focus(b);
      reveal(ui.nav,b);
    } else if (area === 'search') focus(ui.search);
    else if (ui.items.length) {
      const b = ui.grid.children[ui.index];
      focus(b);
      reveal(ui.pane,b);
    } else focus(ui.emptyAction);
  }
  function selectVideo(index, vertical = false) {
    ui.pending = null;
    ui.index = Math.max(0, Math.min(index,ui.items.length-1));
    if (!vertical) ui.column = ui.index % count();
    selectArea('grid');
    loadMore();
  }
  function goMenu(index) {
    ui.menuIndex = Math.max(0,Math.min(index,sections.length-1));
    selectArea('menu');
  }
  function webMode() {
    web = true;
    unmount();
  }
  function goTo(href) {
    remember();
    // Siempre destinos internos. YouTube se ocupa de la sesión y las secciones.
    location.assign(href);
  }
  function openSection(index) {
    if (index === 1) { openKeyboard(); return; }
    if (index === 5) { webMode(); return; }
    if (index === section() && path() !== '/feed/trending') {
      selectVideo(0);
      return;
    }
    goTo(sections[index][1]);
  }
  function openVideo(index) {
    const item = ui.items[index];
    if (!item) return;
    selectVideo(index);
    remember();
    launched = {id:item.id,from:ui.key,at:Date.now()};
    write(watchKey,launched);
    const a = item.link;
    if (a.isConnected && a.origin === location.origin && a.pathname === '/watch' &&
        new URL(a.href).searchParams.get('v') === item.id && (!a.target || a.target === '_self')) a.click();
    else location.assign('/watch?v=' + encodeURIComponent(item.id));
    schedule();
  }
  function tile(item) {
    const b = button('card','',() => openVideo(Number(b.dataset.index)));
    b.dataset.video = item.id;
    const cover = node('span','cover'), img = node('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const fallback = 'https://i.ytimg.com/vi/' + item.id + '/mqdefault.jpg';
    img.onerror = () => {
      if (img.src !== fallback) img.src = fallback;
      else img.hidden = true;
    };
    img.src = item.src || fallback;
    cover.append(img);
    if (item.duration) cover.append(node('span',item.duration === 'EN VIVO' ? 'badge live' : 'badge',item.duration));
    if (item.percent > 0) {
      const bar = node('span','played');
      bar.style.width = item.percent + '%';
      cover.append(bar);
    }
    const copy = node('div','copy');
    copy.append(node('span','title',item.title),node('span','author',item.channel),node('span','info',item.info));
    b.append(cover,copy);
    return b;
  }
  function mount() {
    const host = node('div');
    host.id = HOST;
    const root = host.attachShadow({mode:'open'});
    const nav = node('nav'), main = node('main'), header = node('header');
    nav.setAttribute('aria-label','YouTube');
    const logo = node('div','logo');
    logo.append(node('i'),node('span','','YouTube'));
    nav.append(logo);
    const active = section();
    const buttons = sections.map(([name,,shape],i) => {
      const b = button('nav','',() => openSection(i));
      b.dataset.nav = i;
      b.setAttribute('aria-label',name);
      if (i === active) b.setAttribute('aria-current','page');
      b.append(icon(shape),node('span','',name));
      if (i === 5) b.append(node('kbd','','F6'));
      nav.append(b);
      return b;
    });
    const heading = path() === '/results' ? 'Resultados para «' + query() + '»' :
      path() === '/feed/trending' ? 'Tendencias' : active === 0 ? 'Recomendados' : sections[active][0];
    const search = button('search','Buscar',openKeyboard);
    search.prepend(icon(sections[1][2]));
    header.append(node('h1','',heading),search);
    const pane = node('div','pane'), grid = node('div','grid');
    const empty = node('div','blank');
    const guestSection = active > 1;
    const emptyAction = button('plain',guestSection ? 'Abrir en YouTube' : 'Buscar videos',guestSection ? webMode : openKeyboard);
    const message = node('h2','','Cargando videos…');
    message.setAttribute('role','status');
    empty.append(icon(sections[active][2]),message,emptyAction);
    pane.append(grid,empty);
    main.append(header,pane);
    const dialog = node('div','dialog');
    dialog.hidden = true;
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-label','Buscar en YouTube');
    const surface = node('div','surface');
    surface.append(nav,main,dialog);
    root.append(node('style','',css),surface);
    const key = entryKey();
    const pending = key && positions.find(p => p?.key === key && typeof p.id === 'string' && Number.isInteger(p.index));
    ui = {host,root,main,nav,buttons,search,pane,grid,empty,emptyAction,dialog,
      key,pending,route:location.pathname + location.search,items:[],area:'grid',index:0,column:0,
      menuIndex:active,loadingAt:-Infinity,sourceSize:-1,started:performance.now()};
    document.documentElement.append(host);
    pane.addEventListener('scroll',() => {
      if (ui?.host === host && !ui.keyboard && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 90) loadMore();
    },{passive:true});
    setTimeout(() => {
      if (ui?.host !== host) return;
      message.textContent = active === 0 ? 'Busca un video para empezar' :
        guestSection ? 'Esta sección aún no tiene videos visibles' : 'No se encontraron videos';
      schedule();
    },1500);
  }

  // Hacer visible el centinela original para que sea YouTube quien pagine.
  // Nunca pulsar botones de la página ni solicitar APIs en segundo plano.
  function loadMore(restoring = false) {
    if (!ui?.items.length || ui.keyboard || web || !isFeed()) return;
    if (!restoring && ui.index < ui.items.length - count()*2 &&
        ui.pane.scrollTop + ui.pane.clientHeight < ui.pane.scrollHeight - 90) return;
    const now = performance.now();
    if (ui.sourceSize === ui.items.length && now - ui.loadingAt < 2000) return;
    const last = ui.items.at(-1).link;
    if (!last.isConnected) return;
    const feed = last.closest('ytd-browse,ytd-search,ytd-rich-grid-renderer,ytd-section-list-renderer');
    const end = feed && [...feed.querySelectorAll('ytd-continuation-item-renderer')].find(el =>
      visible(el) && (last.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
    ui.loadingAt = now;
    ui.sourceSize = ui.items.length;
    (end || last).scrollIntoView({behavior:'instant',block:'end',inline:'nearest'});
  }
  function updateGrid(items) {
    const old = ui.items;
    const before = old[ui.index]?.id;
    const saved = ui.pending;
    let changed = old.length !== items.length;
    // Conservar los nodos existentes al añadir resultados para evitar parpadeos.
    for (const [i,item] of items.entries()) {
      const prev = old[i];
      if (prev && ['id','title','channel','info','duration','percent','src'].every(k => prev[k] === item[k])) continue;
      const b = tile(item);
      b.dataset.index = i;
      const oldNode = ui.grid.children[i];
      if (oldNode) oldNode.replaceWith(b);
      else ui.grid.append(b);
      changed = true;
    }
    while (ui.grid.children.length > items.length) ui.grid.lastElementChild.remove();
    ui.items = items;
    ui.empty.hidden = !!items.length;
    ui.grid.hidden = !items.length;
    if (items.length) {
      const found = items.findIndex(item => item.id === (saved?.id || before));
      ui.index = found >= 0 ? found : Math.min(items.length-1,Math.max(0,saved?.index ?? ui.index));
      if (saved) {
        if (found >= 0 || performance.now()-ui.started > 6000) {
          ui.pending = null;
          ui.pane.scrollTop = Number(saved.top) || 0;
        } else if (items.length <= saved.index) loadMore(true);
      }
      if (saved || !before || old[ui.index]?.id !== before) ui.column = ui.index % count();
    } else ui.index = ui.column = 0;
    if (ui.keyboard) return;
    if (saved || !ui.root.querySelector('[data-focus]') || (changed && (!items.length || !old.length))) selectArea(ui.area);
  }

  // El teclado usa botones reales. No se enfoca un campo editable que pueda
  // abrir también el teclado X11 de ReyTV sobre la cuadrícula.
  function openKeyboard() {
    if (ui.keyboard) return;
    const pad = node('div','pad');
    const head = node('div','heading');
    const close = button('plain','Cerrar',closeKeyboard);
    head.append(node('h2','','Buscar en YouTube'),close);
    const output = node('output');
    const keyboard = ui.keyboard = {pad,output,rows:[[close]],row:1,col:0,typed:false,value:query().slice(0,150)};
    pad.append(head,output);
    const lines = ['1234567890','QWERTYUIOP','ASDFGHJKLÑ','ZXCVBNM.-_','ÁÉÍÓÚÜ&+#@',
      ['Limpiar','Espacio','Borrar','Buscar']];
    for (const line of lines) {
      const row = node('div','keyrow');
      const buttons = [...line].map(value => {
        const key = button('key',value,() => edit(value));
        key.dataset.key = value;
        row.append(key);
        return key;
      });
      keyboard.rows.push(buttons);
      pad.append(row);
    }
    ui.dialog.replaceChildren(pad);
    ui.dialog.hidden = false;
    ui.main.inert = ui.nav.inert = true;
    updateOutput();
    focusKey(2,0);
  }
  function closeKeyboard() {
    ui.keyboard = null;
    ui.main.inert = ui.nav.inert = false;
    ui.dialog.hidden = true;
    ui.dialog.replaceChildren();
    selectArea(ui.area);
  }
  function focusKey(r,c) {
    const kb = ui.keyboard;
    kb.typed = false;
    kb.row = r;
    kb.col = c;
    const key = kb.rows[r][c];
    focus(key);
    reveal(kb.pad,key);
  }
  function updateOutput() {
    const kb = ui.keyboard;
    kb.output.textContent = kb.value;
    kb.output.scrollLeft = kb.output.scrollWidth;
  }
  function edit(value,typed = false) {
    const kb = ui.keyboard;
    if (value === 'Buscar') {
      const terms = kb.value.trim();
      if (terms) goTo('/results?search_query=' + encodeURIComponent(terms));
      return;
    }
    if (value === 'Limpiar') kb.value = '';
    else if (value === 'Borrar') kb.value = [...kb.value].slice(0,-1).join('');
    else if (kb.value.length < 150) kb.value += value === 'Espacio' ? ' ' : typed ? value : value.toLowerCase();
    kb.typed = typed;
    updateOutput();
  }
  function keyboardKey(key) {
    const kb = ui.keyboard;
    const {rows,row,col} = kb;
    if (key === 'Backspace') { edit('Borrar',true); return; }
    if (BACK.includes(key)) { closeKeyboard(); return; }
    if (key === 'Enter') {
      if (kb.typed) edit('Buscar');
      else rows[row][col].click();
      return;
    }
    if (key.length === 1) { edit(key,true); return; }
    const dir = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const n = rows[row].length;
      focusKey(row,(col+dir+n)%n);
    } else if (rows[row+dir]) {
      const next = rows[row+dir];
      const c = row === 0 ? rows[1].length-1 : Math.floor((col+.5)*next.length/rows[row].length);
      focusKey(row+dir,c);
    }
  }
  function walk(key) {
    const {index,area,items,menuIndex} = ui;
    if (key === 'Enter' || key === ' ') {
      if (area === 'menu') openSection(menuIndex);
      else if (area === 'search') openKeyboard();
      else if (items.length) openVideo(index);
      else ui.emptyAction.click();
      return;
    }
    if (BACK.includes(key)) {
      if (area !== 'menu') goMenu(section());
      else if (path() !== '/') goTo('/');
      else selectArea('grid');
      return;
    }
    if (key === '/') { openKeyboard(); return; }
    if (area === 'menu') {
      if (key === 'ArrowUp') goMenu(menuIndex-1);
      if (key === 'ArrowDown') goMenu(menuIndex+1);
      if (key === 'ArrowRight') selectArea('grid');
      return;
    }
    if (area === 'search' || !items.length) {
      if (key === 'ArrowLeft') goMenu(section());
      if (key === 'ArrowDown') selectArea('grid');
      if (key === 'ArrowUp') selectArea('search');
      return;
    }
    ui.pending = null;
    const width = count(), first = index-index%width;
    if (key === 'ArrowLeft') {
      if (index === first) goMenu(section());
      else selectVideo(index-1);
    } else if (key === 'ArrowRight') {
      if (index+1 < first+width && index+1 < items.length) selectVideo(index+1);
      else loadMore();
    } else if (key === 'ArrowDown') {
      if (first+width < items.length) selectVideo(first+width+ui.column,true);
      else loadMore();
    } else if (key === 'ArrowUp') {
      if (first === 0) selectArea('search');
      else selectVideo(first-width+ui.column,true);
    }
  }

  // Cubrir la pestaña del kiosco sin sustituir el reproductor ni invocar la
  // API de pantalla completa fuera de un gesto del usuario.
  const watchCSS = `
    html[data-reytv-watch]{overflow:hidden!important}
    html[data-reytv-watch] ytd-watch-flexy:not([hidden]) #player-container-outer,
    html[data-reytv-watch] #movie_player{
      position:fixed!important;inset:0!important;z-index:2050!important;
      width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;
      margin:0!important;padding:0!important;background:black!important}
    html[data-reytv-watch] #movie_player video.html5-main-video{
      width:100%!important;height:100%!important;inset:0!important;object-fit:contain!important}
    html[data-reytv-watch] #movie_player .html5-video-container{height:100%!important}
    html[data-reytv-watch] ytd-app #masthead-container{visibility:hidden!important}
  `;
  function leavePlayer() {
    if (!playerStyle) return;
    document.documentElement.removeAttribute('data-reytv-watch');
    playerStyle.remove();
    playerStyle = focusedPlayer = null;
    window.dispatchEvent(new Event('resize'));
  }
  function syncPlayer() {
    const player = document.querySelector('#movie_player');
    if (!player || !visible(player) || !launched || launched.id !== videoId() ||
        document.fullscreenElement || blocked()) {
      leavePlayer();
      return;
    }
    if (!playerStyle) {
      playerStyle = node('style','',watchCSS);
      document.head.append(playerStyle);
      document.documentElement.setAttribute('data-reytv-watch','');
      window.dispatchEvent(new Event('resize'));
    }
    if (player !== focusedPlayer) {
      focusedPlayer = player;
      if (!document.activeElement?.closest(EDIT)) player.focus({preventScroll:true});
    }
  }
  function playerKey(key) {
    if (!focusedPlayer || !focusedPlayer.isConnected || document.fullscreenElement || blocked()) return false;
    if (BACK.includes(key)) {
      if (focusedPlayer.querySelector('.ytp-settings-menu:not([style*="display: none"])')?.getClientRects().length) return false;
      const prev = window.navigation?.entries().find(e => e.key === launched.from);
      if (prev && prev.index < window.navigation.currentEntry.index) window.navigation.traverseTo(prev.key);
      else history.back();
      return true;
    }
    if (key === 'Enter' || key === 'MediaPlayPause') {
      if (document.activeElement !== focusedPlayer && document.activeElement?.closest('button,a,[role=button],[role=slider],[role=menuitem]')) return false;
      const toggle = focusedPlayer.querySelector('button.ytp-play-button:not(:disabled)');
      if (!toggle || !visible(toggle)) return false;
      toggle.click();
      return true;
    }
    return false;
  }

  function consume(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  addEventListener('keydown',e => {
    if (ui?.keyboard && e.altKey && e.key === 'ArrowLeft') {
      consume(e);
      closeKeyboard();
      return;
    }
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || document.fullscreenElement ||
        e.target.closest?.(EDIT) || e.target.isContentEditable) return;
    if (e.key === 'F6' && (ui || playerStyle || web && (isFeed() || path() === '/watch'))) {
      consume(e);
      if (e.repeat) return;
      web = !web;
      if (web) { unmount(); leavePlayer(); }
      else sync();
      return;
    }
    if (web) return;
    if (path() === '/watch') {
      if (!e.repeat && playerKey(e.key)) consume(e);
      return;
    }
    if (!ui || !isFeed() || blocked()) return;
    let key = e.key;
    if (key === 'Tab') key = e.shiftKey ? 'ArrowLeft' : 'ArrowRight';
    if (!ARROWS.includes(key) && !BACK.includes(key) && key !== 'Enter' && key !== '/' &&
        key !== ' ' && !(ui.keyboard && key.length === 1)) return;
    consume(e);
    if (e.repeat && (key === 'Enter' || BACK.includes(key) && !(ui.keyboard && key === 'Backspace'))) return;
    if (ui.keyboard) keyboardKey(key);
    else walk(key);
  },true);

  // La URL cambia sin recargar el documento. Escuchar tanto a YouTube como
  // al navegador, y agrupar los cambios de miniatura y filas en un solo pase.
  let timer = 0, observed = false;
  const observer = new MutationObserver(changes => {
    if (changes.some(m => m.type === 'childList' || m.target.closest?.(CARD+',ytd-browse,ytd-search,[role=dialog]'))) schedule(160);
  });
  function observe(on) {
    if (on === observed) return;
    observed = on;
    if (on) observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','href','src','aria-modal']});
    else observer.disconnect();
  }
  function schedule(delay = 0) {
    if (timer && delay) return;
    clearTimeout(timer);
    timer = setTimeout(sync,delay);
  }
  function sync() {
    clearTimeout(timer);
    timer = 0;
    const feed = isFeed();
    observe(feed && !web);
    if (ui && (web || !feed || ui.route !== location.pathname + location.search || blocked() || document.fullscreenElement)) unmount();
    if (web) return;
    if (path() === '/watch') {
      syncPlayer();
      return;
    }
    leavePlayer();
    if (!feed || document.fullscreenElement || blocked()) return;
    if (launched && (entryKey() === launched.from || Date.now()-launched.at > 15000)) {
      // No borrar la intención mientras el clic se está convirtiendo en navegación.
      if (Date.now()-launched.at > 1500) { launched = null; write(watchKey,null); }
    }
    if (!ui && document.activeElement?.closest(EDIT)) return;
    const items = readCards();
    if (!ui) {
      // La vista vacía es necesaria en el Inicio sin recomendaciones.
      if (!items.length && !document.querySelector('ytd-app')) return;
      mount();
    }
    updateGrid(items);
  }
  for (const name of ['yt-navigate-finish','yt-page-data-updated','popstate','pageshow','fullscreenchange']) {
    addEventListener(name,() => schedule(),true);
  }
  window.navigation?.addEventListener('currententrychange',() => schedule());
  addEventListener('resize',() => {
    if (!ui) return;
    ui.column = ui.index % count();
    if (!ui.keyboard) selectArea(ui.area);
  });
  addEventListener('pagehide',() => {
    unmount();
    leavePlayer();
    observe(false);
    clearTimeout(timer);
    timer = 0;
  });
  setInterval(() => {
    if (!document.hidden && !web && (!ui || ui.pending || !isFeed() || ui.route !== location.pathname+location.search)) schedule();
  },1000);
  schedule();
})();
