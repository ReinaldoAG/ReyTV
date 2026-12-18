// Netflix cambia selectores con frecuencia. Mantener una lista conservadora
// de controles de perfil, catálogo y búsqueda; nunca incluir el reproductor.
const catalog = {
  autoStart: true,
  profiles: true,
  route: /^\/(?:browse(?:\/.*)?|profiles(?:\/.*)?|SwitchProfile(?:\/.*)?|manageProfiles(?:\/.*)?|search(?:\/.*)?|title\/.*)\/?$/i,
  links: [
    '.profile-link',
    '.profiles-gate-container a[href]',
    '.profiles-gate-container button',
    '.profiles-gate-container [role="button"]',
    '[data-uia*="profile-link"]',
    '.profile-button',
    '[data-uia*="profile-avatar"]',
    '[data-uia*="profile-select"]',
    '[data-testid*="profile-card"]',
    '[class*="profileCard"]',
    '[class*="profile-card"]',
    '[data-uia*="video-card"]',
    '[data-testid*="video-card"]',
    '[class*="videoCard"]',
    '[class*="video-card"]',
    '.title-card a[href]',
    '.slider-item a[href]',
    '.title-card-container a[href]',
    '[data-uia="title-card-container"] a[href]',
    '.lolomoRow a[href^="/watch/"]',
    '.lolomoRow a[href^="/title/"]',
    '.main-header a[href]',
    '.sub-menu-link',
    'a[href^="/search"]',
    'a[href^="/browse"]',
    'button[aria-label*="Search"]',
    'button[aria-label*="Buscar"]'
  ].join(',')
};

// Cada fila conserva su propio desplazamiento. El motor compartido sigue
// resolviendo espacialmente las pantallas que no podemos clasificar.
catalog.television = ({visible,blockingDialog,entries,nearest,firstVisible,
                       select,reset,showHint,typing,current,stats}) => {
  const ROW='section[data-uia^="carousel-row-section"],section.carousel-row,.lolomoRow,[data-uia="lolomo-row"],[data-uia="row"],.slider,[data-uia="slider"],[aria-roledescription="carousel"],[aria-roledescription="carrusel"],[data-uia="carousel"],[data-testid="carousel"]';
  const CARD='a[data-uia="standard-card"],a[data-uia="progress-card"],.slider-item,.title-card,.title-card-container,[data-uia*="title-card"],[data-testid*="title-card"],[data-uia="video-card"]';
  const ACTION='a[href],button,[role="button"],[role="link"],[role="menuitem"],[tabindex],.searchTab,.account-dropdown-button,.sub-menu-link';
  const MENU='.pinning-header,.main-header,header,nav,[role="navigation"]';
  const HERO='.billboard-row,.billboard,.billboard-motion,[data-uia="billboard"]';
  const PROFILE='.profiles-gate-container,.profile-gate,[data-uia="profile-gate"]';
  const POP='[role="menu"],.account-drop-down,.sub-menu,.previewModal--container,.more-like-this-container[aria-modal=true]';
  const PREV='.handlePrev,[aria-label*="previous" i],[aria-label*="anterior" i]';
  const NEXT='.handleNext,[aria-label*="next" i],[aria-label*="siguiente" i]';
  const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  const rect=el=>el.getBoundingClientRect();
  const cx=el=>{const r=rect(el);return r.left+r.width/2;};
  const player=el=>!!el?.closest?.('.watch-video,.watch-video--player-view,[data-uia="player"],.VideoContainer,video');
  const style=document.createElement('style');
  style.textContent=`
    [data-reytv-focus]{outline:none!important}
    html:has([data-reytv-tv]){overflow-x:clip}
    [data-reytv-tv]:has([data-reytv-focus]) .lolomoRow .slider:has(.handle){
      mask-image:linear-gradient(90deg,transparent var(--tv-edge),black var(--tv-edge),
        black calc(100% - var(--tv-edge)),transparent calc(100% - var(--tv-edge)))}
    [data-reytv-tv] .slider:has(.handle:hover){mask-image:none!important}
    [data-reytv-tv]{--tv-edge:clamp(24px,2.94vw,64px);--tv-gap:clamp(12px,1.176vw,22px)}
    [data-reytv-tv] .lolomoRow .rowHeader{margin-inline:var(--tv-edge);padding-inline:0;font-size:clamp(19px,1.65vw,32px)}
    [data-reytv-tv] .lolomoRow .slider{padding-inline:var(--tv-edge)}
    [data-reytv-tv] .slider .handle{width:var(--tv-edge)}
    /* Los carruseles paginados calculan su avance según el ancho original. */
    [data-reytv-tv] .sliderContent > .slider-item{box-sizing:border-box;padding-inline:calc(var(--tv-gap)/2)}
    [data-reytv-native]{display:flex!important;gap:var(--tv-gap);scroll-snap-type:x proximity;scrollbar-width:none}
    [data-reytv-native] > .slider-item{flex:0 0 calc((100% - 4 * var(--tv-gap))/5)!important;padding-inline:0!important;scroll-snap-align:start}
    @media(max-width:960px){[data-reytv-native] > .slider-item{flex-basis:calc((100% - 2 * var(--tv-gap))/3)!important}}
  `;
  const frame=document.createElement('div');
  frame.setAttribute('aria-hidden','true');
  frame.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;box-sizing:border-box;border:4px solid white;border-radius:8px;box-shadow:0 0 0 2px #0009';
  let rows=null, cache=new WeakMap(), memory=new WeakMap(), last=null, targetX=null;
  let hoverTrigger=null;
  let pending=null, reason='', motion='reposo', url=location.href, raf=0;
  const observer=new MutationObserver(changes=>{
    if(url!==location.href){leave();return;}
    for(const change of changes){
      const row=change.target.closest(ROW);
      if(row)cache.delete(row);
      else if([...change.addedNodes,...change.removedNodes].some(n=>
        n.nodeType===1&&(n.matches(ROW)||n.querySelector(ROW))))rows=null;
    }
    if(!pending && current() && !current().isConnected){
      if(!overlay())restore();
      else reset();
    }
  });
  function leave(){
    reset();
    observer.disconnect();
    document.querySelectorAll('[data-reytv-native]').forEach(el=>el.removeAttribute('data-reytv-native'));
    document.body?.removeAttribute('data-reytv-tv');
    style.remove();
    rows=last=targetX=hoverTrigger=null;
    memory=new WeakMap();
    cache=new WeakMap();
    url=location.href;
  }
  addEventListener('pointerdown',()=>{hoverTrigger=null;},true);
  addEventListener('pagehide',leave);
  addEventListener('popstate',leave);
  window.navigation?.addEventListener('currententrychange',()=>{if(url!==location.href)leave();});
  function start(){
    if(location.href!==url)leave();
    if(style.isConnected)return;
    document.head.append(style);
    if(/^\/(browse|search)(\/|$)/i.test(location.pathname)&&!document.querySelector(PROFILE))
      document.body.setAttribute('data-reytv-tv','');
    observer.observe(document.body,{childList:true,subtree:true});
  }
  function clear(){
    clearTimeout(pending?.timer);
    pending=null;
    motion='reposo';
    frame.remove();
  }
  function draw(){
    raf=0;
    if(!current()?.isConnected||!frame.isConnected)return;
    const r=rect(current());
    Object.assign(frame.style,{left:(r.left-7)+'px',top:(r.top-7)+'px',
      width:(r.width+14)+'px',height:(r.height+14)+'px'});
  }
  function redraw(){if(frame.isConnected&&!raf)raf=requestAnimationFrame(draw);}
  addEventListener('scroll',redraw,true);
  addEventListener('resize',redraw);
  function paint(el){
    const r=rect(el);
    if(el.closest('dialog,[role=dialog],[aria-modal=true]')){
      el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }else if(!el.closest(MENU)){
      const top=Math.max(88,innerHeight*.16), bottom=innerHeight*.9;
      if(r.top<top||r.bottom>bottom)
        scrollBy({top:r.top<top?r.top-top:r.bottom-bottom,behavior:'instant'});
    }else if(r.bottom<=0)scrollTo({top:0,behavior:'instant'});
    const host=el.closest('dialog:modal')||document.body;
    if(frame.parentNode!==host)host.append(frame);
    draw();
  }
  function usable(el){
    return el && !el.closest('form,[inert],[hidden],[aria-hidden=true],[aria-disabled=true],:disabled') &&
      !typing(el)&&!player(el)&&(!el.matches('a[href]')||el.origin===location.origin)&&visible(el);
  }
  function groups(){
    // Preferir el slider interno. El encabezado de categoría no es una tarjeta.
    if(!rows)rows=[...document.querySelectorAll(ROW)].filter(el=>
      !el.querySelector(ROW)&&!el.closest(HERO+','+PROFILE+','+MENU));
    return rows;
  }
  function cards(row){
    if(cache.has(row))return cache.get(row);
    const track=row.querySelector('.sliderContent')||row;
    if(document.body.hasAttribute('data-reytv-tv')&&/auto|scroll/.test(getComputedStyle(track).overflowX)
        &&track.querySelector(':scope > .slider-item')&&!row.querySelector(PREV+','+NEXT))
      track.setAttribute('data-reytv-native','');
    let nodes=row.querySelectorAll('.slider-item');
    if(!nodes.length)nodes=row.querySelectorAll(CARD);
    if(!nodes.length)nodes=row.querySelectorAll(ACTION);
    const list=new Set();
    for(const n of nodes){
      if(n.closest(PREV+','+NEXT))continue;
      const primary='a[href],button,[role=button],[role=link]';
      const el=n.matches(primary)?n:n.querySelector(primary)||
        n.querySelector('[tabindex],.title-card,[onclick]')||n;
      if(!el.classList.contains('slider-item')||el.matches(ACTION)||el.onclick)list.add(el);
    }
    const result=[...list];
    cache.set(row,result);
    return result;
  }
  function viewport(row){
    const r=rect(row),css=getComputedStyle(row);
    const inset=row.querySelector('.handle')?parseFloat(css.paddingLeft):0;
    const track=row.querySelector('.sliderContent');
    const clip=track&&/auto|scroll|hidden|clip/.test(getComputedStyle(track).overflowX)?rect(track):r;
    return [Math.max(0,r.left+inset,clip.left),Math.min(innerWidth,r.right-inset,clip.right)];
  }
  function shown(row){
    const [left,right]=viewport(row);
    return cards(row).filter(el=>{
      const r=rect(el);
      return r.width>20&&r.height>20&&r.left>=left-2&&r.right<=right+2&&usable(el);
    }).sort((a,b)=>cx(a)-cx(b));
  }
  function identity(el){
    const video=el.closest('[data-video-id]')?.dataset.videoId;
    if(video)return video;
    if(el.matches('a[href]')){
      const link=new URL(el.href);
      const id=link.searchParams.get('jbv');
      if(id)return id;
      if(/^\/(watch|title)\//.test(link.pathname))return link.pathname;
    }
    return el.querySelector('img')?.alt||el.getAttribute('aria-label')||
      el.textContent.trim().slice(0,80)||el.getAttribute('href')||el;
  }
  const closest=(items,x)=>items.reduce((best,el)=>!best||Math.abs(cx(el)-x)<Math.abs(cx(best)-x)?el:best,null);
  function choose(el,vertical=false){
    if(!el)return false;
    const row=el.closest(ROW);
    if(row){
      if(!vertical||targetX===null)targetX=cx(el);
      memory.set(row,identity(el));
      last=row;
    }
    reason='';
    return select(el);
  }
  function remembered(row){
    const items=shown(row);
    return items.find(el=>identity(el)===memory.get(row))||closest(items,targetX??0);
  }
  function restore(){
    const item=last?.isConnected&&remembered(last);
    if(item)choose(item,true);
    else reset();
  }
  function controls(selector){
    const list=new Set();
    for(const root of document.querySelectorAll(selector)){
      for(const el of root.querySelectorAll(ACTION)){
        if(!usable(el)||el.closest(POP)||el.querySelector(ACTION))continue;
        const r=rect(el);
        if(r.width>=12&&r.height>=12&&r.left>=0&&r.right<=innerWidth+1)list.add(el);
      }
    }
    return [...list].sort((a,b)=>cx(a)-cx(b));
  }
  function vertical(row,dir){
    const list=groups();
    for(let i=list.indexOf(row)+dir;i>=0&&i<list.length;i+=dir){
      const next=remembered(list[i]);
      if(next)return choose(next,true);
    }
    if(dir<0){
      const hero=closest(controls(HERO),targetX);
      if(hero)return choose(hero);
      const menu=closest(controls(MENU),targetX);
      if(menu)return choose(menu);
    }
    reason=dir<0?'inicio del catálogo':'fin del catálogo';
  }
  function initial(){
    for(const row of groups()){
      const r=rect(row);
      if(r.bottom>60&&r.top<innerHeight){
        const el=shown(row).find(item=>rect(item).bottom>60&&rect(item).top<innerHeight);
        if(el)return el;
      }
    }
    return firstVisible(entries())?.el;
  }
  function moveStrip(items,dir){
    const next=items[items.indexOf(current())+dir];
    if(next)choose(next);
    else reason='límite del menú';
  }
  function afterPage(job){
    if(job!==pending)return;
    if(location.href!==url||document.fullscreenElement||typing(document.activeElement)||blockingDialog()){
      reset();return;
    }
    const row=job.row.isConnected?job.row:groups()[job.index];
    const items=row?shown(row):[];
    const ordered=job.dir>0?items:items.slice().reverse();
    const at=ordered.findIndex(el=>identity(el)===job.id);
    const fresh=ordered.slice(at+1).find(el=>!job.before.has(identity(el)));
    const stamp=items.map(el=>Math.round(cx(el))).join(',');
    const settled=fresh && fresh===job.fresh && stamp===job.stamp &&
      !row.getAnimations({subtree:true}).some(a=>a.transitionProperty==='transform'&&a.playState==='running');
    if(!settled&&performance.now()<job.end){
      job.stamp=stamp;
      job.fresh=fresh;
      job.timer=setTimeout(()=>afterPage(job),65);
      return;
    }
    pending=null;
    motion='reposo';
    if(fresh){
      choose(fresh);
      if(job.queued)navigate(job.queued);
    }else{
      const old=items.find(el=>identity(el)===job.id)||closest(items,targetX);
      if(old)choose(old);
      else restore();
      reason='sin títulos nuevos';
    }
  }
  function horizontal(row,dir){
    const items=shown(row),pos=items.indexOf(current());
    if(pos>=0&&items[pos+dir])return choose(items[pos+dir]);
    const el=current(), all=cards(row);
    const adjacent=all[all.indexOf(el)+dir];
    const control=row.querySelector(dir>0?NEXT:PREV);
    const pages=row.closest('.lolomoRow')?.querySelectorAll('.pagination-indicator > li');
    if(pages?.length&&pages[dir>0?pages.length-1:0].classList.contains('active')){
      reason='extremo de la fila';return;
    }
    let advance;
    // Preferir el control de Netflix para que React mantenga su índice y cargue la página siguiente.
    if(control&&!control.closest(':disabled,[aria-disabled=true],.disabled,[hidden]')){
      advance=()=>control.click();
    }else if(adjacent&&!control){
      // Sin botones, desplazar sólo el área que recorta la pista transformada.
      for(let p=el.parentElement;p&&row.contains(p);p=p.parentElement){
        if(p.scrollWidth<=p.clientWidth+1||!/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX))continue;
        const r=rect(adjacent),box=rect(p);
        const delta=dir>0?r.right-box.right:r.left-box.left;
        if(delta*dir>0){advance=()=>p.scrollBy({left:delta,behavior:'instant'});break;}
      }
    }
    if(!advance){reason='extremo de la fila';return;}
    motion=dir>0?'avanzando':'retrocediendo';
    const job=pending={row,dir,index:groups().indexOf(row),before:new Set(items.map(identity)),
      id:identity(el),end:performance.now()+1400};
    advance();
    job.timer=setTimeout(()=>afterPage(job),65);
  }
  function overlay(){
    return blockingDialog()||[...document.querySelectorAll(PROFILE+','+POP)].find(el=>
      usable(el)&&rect(el).bottom>0&&rect(el).top<innerHeight&&rect(el).right>0&&rect(el).left<innerWidth);
  }
  function navigate(key){
    const scope=overlay();
    if(scope&&!scope.contains(current()))reset();
    if(!current()){
      const first=scope?firstVisible(entries(scope))?.el:initial();
      if(!first)return false;
      choose(first);
    }
    const el=current(),row=el.closest(ROW);
    const dir=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
    const across=key==='ArrowLeft'||key==='ArrowRight';
    reason='';
    if(!scope&&row&&groups().includes(row)){
      if(across)horizontal(row,dir);
      else vertical(row,dir);
    }else if(!scope&&el.closest(MENU+','+HERO)&&groups().length){
      const menu=el.closest(MENU);
      if(across)moveStrip(controls(menu?MENU:HERO),dir);
      else if(dir<0&&!menu)choose(closest(controls(MENU),cx(el)));
      else if(dir>0){
        const hero=menu&&closest(controls(HERO),cx(el));
        choose(hero||(last?.isConnected&&remembered(last))||initial(),true);
      }
    }else{
      const items=entries(scope);
      const from=items.find(i=>i.el===el);
      if(!from||!choose(nearest(from,items,key)))reason='sin vecino en esa dirección';
    }
    return true;
  }
  function diagnose(){
    const scope=overlay();
    if(!current())choose(scope?firstVisible(entries(scope))?.el:initial());
    const el=current(),row=el?.closest(ROW),list=groups();
    const zone=!el?'sin selección':el.closest(PROFILE)?'perfiles':scope?'diálogo o submenú':
      el.matches('.searchTab,[aria-label*="buscar" i],[aria-label*="search" i],a[href^="/search"]')?'búsqueda':
      location.pathname.startsWith('/title/')?'ficha':
      row?'catálogo':el.closest(MENU)?'menú':el.closest(HERO)?'destacado':
      location.pathname.startsWith('/search')?'búsqueda':'espacial';
    const version=globalThis.chrome?.runtime?.getManifest?.().version||'1.0.4';
    const count=list.length?list.reduce((total,r)=>total+cards(r).length,0):document.querySelectorAll(CARD).length;
    const info=row?' · fila '+(list.indexOf(row)+1)+' · posición '+(cards(row).indexOf(el)+1):'';
    const empty=el?'':' · No se detectaron tarjetas · DOM '+(stats().total||0)+' · ocultos '+(stats().hidden||0)+' · tapados '+(stats().covered||0);
    showHint('ReyTV Experience activa · '+version+' · '+innerWidth+' × '+innerHeight+
      ' · '+list.length+' filas · '+count+' tarjetas · '+zone+info+' · '+motion+(reason?' · '+reason:'')+empty);
  }
  function consume(e){e.preventDefault();e.stopPropagation();return true;}
  function waiting(e){
    if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
       location.href!==url||typing(e.target)||player(e.target)||document.fullscreenElement){reset();return false;}
    if(arrows.includes(e.key))pending.queued=e.key;
    else if(e.key==='F6')diagnose();
    else if(e.key==='Escape')reset();
    else if(e.key!=='Enter')return false;
    return consume(e);
  }
  let lastMove=-Infinity;
  function key(e){
    if(e.key==='Escape'&&hoverTrigger){
      const trigger=hoverTrigger;
      hoverTrigger=null;
      trigger.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:document.body}));
      if(usable(trigger))choose(trigger);
      return consume(e);
    }
    if(e.key==='F6'){start();diagnose();return consume(e);}
    if(e.key==='Enter'&&current()){
      const scope=overlay();
      if(e.repeat||(scope&&!scope.contains(current())))return consume(e);
      const trigger=current().closest('.account-dropdown-button');
      if(trigger&&!scope){
        // React puede abrir este menú exclusivamente al entrar el puntero.
        trigger.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,relatedTarget:document.body}));
        const popup=overlay();
        if(popup){
          hoverTrigger=trigger;
          choose(firstVisible(entries(popup))?.el);
          return consume(e);
        }
      }
      hoverTrigger=null;
      const row=current()?.closest(ROW);
      if(!usable(current())||(row&&!scope&&!shown(row).includes(current()))){
        reset();
        return consume(e);
      }
    }
    if(!arrows.includes(e.key))return false;
    if(e.repeat&&performance.now()-lastMove<90)return consume(e);
    lastMove=performance.now();
    start();
    if(navigate(e.key))consume(e);
    return true;
  }
  return {paint,key,clear,busy:()=>!!pending,pending:waiting,player};
};

/* Catálogo de ReyTV. Solo proyecta elementos que Netflix ya ofrece en la página.
 * El reproductor, los perfiles, el PIN y la sesión quedan en manos de Netflix. */
(() => {
  const ROW = 'section[data-uia^="carousel-row-section"],section.carousel-row';
  const CARD = 'a[data-uia$="-card"]';
  const DIALOG = 'dialog[open],[aria-modal="true"],[role="dialog"]';
  const PREVIEW = '.previewModal--container,[data-uia="preview-modal"],[data-uia="preview-modal-container"],[data-uia="title-detail-modal"]';
  const EPISODE = '.titleCardList--container,[data-uia="episode-item"],[data-uia^="episode-card"],[data-uia^="episode-list-item"]';
  const ACTION = 'button,a[href],[role="button"],[role="link"]';
  const EDITING = 'input,textarea,select,form,[contenteditable],[role="textbox"],[role="slider"],iframe,video';
  const arrows = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  const back = ['Escape','Backspace','BrowserBack','GoBack'];
  const compact = matchMedia('(max-width: 900px)');
  const columns = () => compact.matches ? 3 : 5;
  const clamp = (n, max) => Math.max(0, Math.min(max, n));
  const browse = () => /^\/(?:browse|search)(?:\/|$)/.test(location.pathname);
  const jbv = () => new URL(location.href).searchParams.get('jbv');
  const base = () => {
    const url = new URL(location.href);
    url.searchParams.delete('jbv');
    url.searchParams.delete('trackId');
    return url.pathname + url.search;
  };
  const clean = el => el?.textContent?.replace(/\s+/g, ' ').trim() || '';
  const label = el => el?.getAttribute('aria-label') || clean(el) || el?.title || '';
  const imageURL = img => img?.currentSrc || img?.src || '';
  const visible = el => el?.isConnected && !el.closest('[hidden],[inert],[aria-hidden=true]') &&
    el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const usable = el => visible(el) && !el.closest('form,:disabled,[aria-disabled=true]') &&
    (!el.matches('a[href]') || el.origin === location.origin);
  const findVisible = (parent, selector) => [...parent.querySelectorAll(selector)].find(visible);
  const dialog = () => findVisible(document,DIALOG);
  const profile = () => document.querySelector('.profiles-gate-container,.profile-gate,[data-uia="profile-gate"]');
  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  function button(cls, title, action) {
    const el = node('button', cls, title);
    el.type = 'button';
    el.tabIndex = -1;
    el.onclick = action;
    return el;
  }
  function photo(src, cls) {
    const img = node('img', cls);
    img.alt = '';
    img.draggable = false;
    img.onerror = () => { img.hidden = true; };
    if (src) img.src = src;
    return img;
  }

  let host, root, main, sheet, lock, rows = [], r = 0, column = 0;
  let detail = null, disabled = false, page = '', saved = null, frame = 0, sourceCount = 0;
  const version = globalThis.chrome?.runtime?.getManifest?.().version || '1.0.11';
  const css = `
    :host{all:initial;position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;
      color:#f8f8fb;background:radial-gradient(ellipse at 12% 0%,#2b151b 0%,#131216 40%,#0d0d10 78%);
      font:500 clamp(16px,1.32vw,25px)/1.38 Arial,sans-serif;direction:ltr;isolation:isolate;
      --edge:clamp(40px,4.1vw,100px);--gap:clamp(14px,1.2vw,26px);--ring:clamp(3px,.24vw,5px)}
    *,*::before,*::after{box-sizing:border-box}
    [hidden]{display:none!important}
    header{flex:none;display:flex;align-items:center;padding-inline:var(--edge)}
    :host{--bar:clamp(68px,6.5vw,210px);--edge:clamp(40px,3.3vw,100px)}
    header,main{margin-left:var(--bar)}
    header{height:clamp(54px,9vh,108px);font-weight:700;letter-spacing:-.025em;font-size:1.33em;overflow:hidden}
    header:empty{height:2.7vh}
    header span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sidebar{position:absolute;inset:0 auto 0 0;width:var(--bar);background:#101013;
      display:flex;flex-direction:column;align-items:center;gap:min(1.2vh,.55em);z-index:1;border-right:1px solid #ffffff0d}
    .monogram{width:clamp(16px,1.52vw,48px);aspect-ratio: .58;position:relative;margin:3.5vh 0 4.2vh;flex:none}
    .monogram::before,.monogram::after,.monogram i{content:"";position:absolute;inset:0 auto 0 0;width:32%;background:#bb0811}
    .monogram::after{left:auto;right:0}
    .monogram i{transform:skewX(21.5deg);left:34%;background:#f30919;z-index:1;box-shadow:0 1px 5px #0006}
    .nav-item{display:grid;place-items:center;position:relative;width:min(64%,10vh);aspect-ratio:1;
      color:#c2c1c6;border-radius:24%;flex:none}
    .nav-item svg{width:48%;fill:none;stroke:currentColor;stroke-linejoin:round;stroke-linecap:round;stroke-width:1.85}
    .nav-item[aria-current]{color:#ff3945;background:#32181f}
    .nav-item:hover,.nav-item[data-selected]{color:#141415;background:white}
    .tag{display:none;position:absolute;left:calc(100% + .65em);white-space:nowrap;padding:.48em .85em;
      background:white;color:#18181c;font-weight:650;font-size:.91em;border-radius:.55em;box-shadow:0 4px 18px #0007}
    .nav-item:hover .tag,.nav-item[data-selected] .tag{display:block}
    .empty{display:grid;place-content:center;min-height:60vh;color:#c4c4cc}
    .pad{width:min(77vw,128vh);border-radius:1.25em;padding:1.55em 1.75em;background:#1c1c21;
      max-height:96vh;overflow:auto;scrollbar-width:none;font-size:clamp(14px,min(1.45vw,2.6vh),48px)}
    .pad .heading{display:flex;align-items:center;justify-content:space-between}
    .pad h2{font-size:1.3em;margin:0}
    .pad output{display:block;background:#101014;border:1px solid #ffffff22;border-radius:.55em;overflow:hidden;
      min-height:2.7em;margin:1em 0;white-space:pre;padding:.6em 1em;font-size:1.25em}
    .pad output::after{content:"";border-right:.11em solid #ed1928;margin-left:.08em}
    .pad output:empty::before{content:"Títulos, personas o géneros";color:#aaaab2}
    .keyrow{display:flex;gap:.45em;margin-top:.45em}
    .keyrow button,.pad .plain{flex:1;min-width:0;height:2.35em;text-align:center;background:#303036;font-weight:600;border-radius:.48em}
    .pad .plain{flex:none;padding-inline:1em;font-size:.88em}
    .keyrow:last-child button{height:2.7em;margin-top:.2em}
    .pad [data-key="Buscar"]{background:#d50f1d}
    .pad button:hover,.pad button[data-selected]{background:white;color:#111115}
    strong{font-size:clamp(25px,2.22vw,46px);letter-spacing:-.055em;font-weight:900;color:#f10c1a}
    small{margin-left:auto;color:#aaa8ae;font-size:clamp(13px,.92vw,19px);letter-spacing:.02em}
    main,.sheet,.list{overflow:auto;overscroll-behavior:contain;scrollbar-width:none;overflow-anchor:none}
    main{min-height:0;flex:1;padding:8px var(--edge) 5vh}
    h1,h2,h3,p{margin:0}
    h2{font-size:clamp(19px,1.66vw,36px);font-weight:650;line-height:1.24;letter-spacing:-.025em;
      margin-bottom:clamp(14px,1.23vw,24px);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .group{margin-bottom:clamp(24px,3.35vh,46px)}
    .strip{display:grid;position:relative;grid-template-columns:repeat(var(--count),minmax(0,1fr));
      gap:var(--gap);align-items:start}
    button{border:0;outline:0;padding:0;background:none;color:inherit;text-align:left;
      cursor:pointer;font:inherit;-webkit-tap-highlight-color:transparent}
    .card{min-width:0;border-radius:9px;color:#bebec6}
    .cover{display:block;position:relative;aspect-ratio:16/9;border-radius:inherit;background:#232329}
    .cover img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
    .caption{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;
      padding:clamp(9px,.77vw,16px) 1px 0;font-size:clamp(14px,1.09vw,22px);line-height:1.25}
    .card:hover,.card[data-selected]{color:white}
    .card:hover .cover{filter:brightness(1.1)}
    [data-selected] .cover,.sheet [data-selected]{outline:var(--ring) solid white;outline-offset:3px;
      box-shadow:0 4px 12px #0008}
    .arrow{position:absolute;display:grid;place-items:center;top:50%;transform:translateY(-50%);
      width:calc(var(--edge) - 15px);height:75%;border-radius:9px;color:#e2dfe5}
    .arrow:hover{background:#ffffff1a;color:white}
    .arrow::after,.back::before,.more::after{content:"";display:block;width:.72em;height:.72em;
      border:solid currentColor;border-width:0 .16em .16em 0;transform:rotate(-45deg)}
    .prev{right:calc(100% + 9px)}.prev::after{transform:rotate(135deg)}
    .next{left:calc(100% + 9px)}
    .rail{position:absolute;inset:0 0 auto;display:grid;grid-template-columns:inherit;gap:inherit;pointer-events:none}
    .rail::before{content:"";width:100%;aspect-ratio:16/9}
    .rail .arrow{pointer-events:auto}
    .sheet{position:absolute;inset:0;z-index:2;background:#0d0d10}
    .hero{position:relative;isolation:isolate;min-height:100%;display:flex;flex-direction:column;
      justify-content:center;padding:5vh var(--edge);background:radial-gradient(ellipse at 0% 100%,#26141a,transparent 59%)}
    .hero.series{min-height:64vh;padding-block:4vh 5vh}
    .art{position:absolute;inset:0 0 0 auto;z-index:-1;width:67%;height:100%;object-fit:cover;object-position:60% center;
      mask-image:linear-gradient(to right,transparent,#000 60%)}
    .hero::before{content:"";position:absolute;inset:0;pointer-events:none;
      background:linear-gradient(90deg,#0d0d10 3%,#0d0d10d6 32%,transparent 80%),linear-gradient(0deg,#0d0d10 1%,transparent 50%)}
    .hero>*:not(.art){position:relative}
    .brand{display:flex;align-items:center;gap:1em;margin-bottom:3.6vh}
    .brand strong{font-size:1.3em}
    .brand span{padding-left:1em;border-left:1px solid #ffffff55;color:#ddd;font-size:.86em}
    h1{max-width:64%;font-size:clamp(34px,min(4.6vw,8vh),100px);font-weight:750;
      line-height:1.04;letter-spacing:-.045em;overflow-wrap:anywhere;text-wrap:balance;text-shadow:0 2px 18px #0009}
    .meta{display:flex;flex-wrap:wrap;align-items:center;gap:.8em;color:#d2d0d8;font-weight:600;margin-top:1.7vh;font-size:.92em}
    .rating{border:1px solid #9a999f;border-radius:3px;padding:0 .38em}
    .subtitle{font-size:1.12em;margin:2.2vh 0 0}
    .summary,.subtitle,.meta{max-width:min(49vw,46em);text-shadow:0 2px 6px #000a}
    .summary{font-size:1.04em;margin-top:1.3vh;line-height:1.48;color:#e1e0e4;white-space:normal}
    .progress{display:flex;align-items:center;gap:.9em;color:#dfdee3;font-size:.9em;margin-top:2.4vh}
    .meter{width:clamp(130px,17vw,380px);height:.33em;background:#ffffff42;border-radius:1em;overflow:hidden}
    .meter i{height:100%;display:block;background:#fa2432}
    .actions{display:flex;gap:var(--gap);flex-wrap:wrap;margin-top:3.5vh}
    .action{min-height:2.85em;display:inline-flex;gap:.68em;align-items:center;padding:.6em 1.22em;
      font-weight:650;border-radius:.5em;background:#35353bea;color:#fff}
    .action:hover,.episode:hover,.choice:hover{background:#505058}
    .action[data-selected],.action.primary{background:#fff;color:#111}
    .primary:not([data-selected]){background:#d4d3d8}
    .play::before{content:"";border:solid transparent;border-width:.49em 0 .49em .8em;border-left-color:currentColor}
    .back::before{transform:rotate(135deg);width:.6em;height:.6em}
    .more::after{transform:rotate(45deg);width:.5em;height:.5em;margin-top:-.25em}
    .episodes{padding:0 var(--edge) 6vh}
    .episodes h2{margin:0}.episode-head{display:flex;gap:1em;align-items:center;justify-content:space-between;min-height:3em;margin-bottom:2.1vh}
    .episode,.choice{background:#1b1b21;border-radius:.58em;width:100%;display:flex;align-items:center;
      gap:1.1em;padding:.82em 1.15em;margin-bottom:var(--gap)}
    .episode[data-selected],.choice[data-selected]{background:#303038}
    .episode img{width:14vw;aspect-ratio:16/9;object-fit:cover;border-radius:.35em}
    .episode b{font-size:1.1em}.episode p{color:#c2c2cb;font-size:.92em;margin-top:.4em}
    .number{font-weight:600;color:#c7c6cd;min-width:1.6em;text-align:center}
    .duration{margin-left:auto;white-space:nowrap;color:#ccc;font-size:.95em}
    .popup{position:fixed;inset:0;background:#000b;display:grid;place-items:center;z-index:3}
    .list{padding:1.4em;background:#222229;border-radius:1em;width:min(90vw,25em);max-height:78vh}
    .hint{position:absolute;z-index:5;bottom:5vh;left:var(--edge);padding:.7em 1.2em;
      border-radius:.6em;background:#27272dec;box-shadow:0 .3em 2em #0008}
    @media (max-width:900px){.summary,.subtitle,.meta,h1{max-width:84%}.art{opacity:.55}.action{padding-inline:.8em}}
    @media (prefers-reduced-motion:no-preference){
      .art{animation:appear .22s ease-out}.card,.action{transition:color .12s,background-color .12s}
      @keyframes appear{from{opacity:0}}
    }`;

  // Las secciones conservan la sesión y los destinos del menú de Netflix.
  const sections = [
    ['Inicio','/browse',/^inicio$|^home$/i,'M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],
    ['Buscar','/search',/^buscar$|^search$/i,'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6'],
    ['Series','/browse/genre/83',/^(series|tv shows)$/i,'M3 6h18v13H3zM9 22h6M8 2l4 4 4-4'],
    ['Películas','/browse/genre/34399',/^(pel[ií]culas|movies)$/i,'M3 10h18v10H3zM3 10 2 5l18-3 1 5zM7 5l3 4m4-5 3 4'],
    ['Mi lista','/browse/my-list',/^(mi lista|my list|tu lista)$/i,'M5 3h14v18l-7-5-7 5Z']
  ];
  const query = () => new URLSearchParams(location.search).get('q') || '';
  const currentPath = () => location.pathname.replace(/\/$/,'');
  const sourceLinks = () => [...document.querySelectorAll('header a[href],nav a[href],.pinning-header a[href],[role=navigation] a[href],.navigation-tab a[href]')]
    .filter(a => a.origin===location.origin && /^\/browse(?:\/|$)/.test(a.pathname) && !a.href.includes('jbv='));
  function sectionURLs() {
    const links=sourceLinks();
    return sections.map(([,path,pattern],i)=>{
      const a=i>1 && links.find(a=>pattern.test(label(a).trim()) && a.pathname!=='/browse');
      return a ? a.pathname+a.search : path;
    });
  }
  let nav, menu=-1, keyboard=null, active=0, routes;
  const special = () => /^\/(?:search|browse\/(?:my-list|genre\/\d+|latest|my-netflix))(?:\/|$)/.test(location.pathname);
  const storage='reytv.netflix.position.';
  function positionKey(){
    // Guardar búsquedas solo por la clave opaca de la entrada del historial.
    return storage+(currentPath()==='/search' ? 'search' : currentPath());
  }
  function saveSpot(){
    if (!rows.length || !host || page!==base()) return;
    const row=rows[r], item=row.items[selected(row)];
    const data={id:movieKey(item),r,first:row.first,top:main.scrollTop,starts:rows.slice(0,100).map(x=>x.first)};
    if (currentPath()==='/search') data.key=window.navigation?.currentEntry?.key;
    try { sessionStorage.setItem(positionKey(),JSON.stringify(data)); } catch {}
  }
  function movieKey(item) {
    const url=new URL(item.a.href || location.href);
    return url.searchParams.get('jbv') || url.pathname.match(/^\/(?:watch|title)\/(\d+)/)?.[1] || item.title;
  }
  function restoreSpot(){
    try {
      const data=JSON.parse(sessionStorage.getItem(positionKey()));
      if (!data || !Array.isArray(data.starts) ||
          (currentPath()==='/search' && data.key!==window.navigation?.currentEntry?.key)) return 0;
      const match=row=>row?.items.some(item=>movieKey(item)===data.id);
      const i=match(rows[data.r]) ? data.r : rows.findIndex(match);
      if (i<0) return 0;
      r=i;
      rows.forEach((row,j)=>{
        if (Number.isInteger(data.starts[j])) row.first=clamp(data.starts[j],row.items.length-columns());
      });
      column=position(rows[i],rows[i].items.findIndex(item=>movieKey(item)===data.id),columns());
      return Number(data.top)||0;
    } catch { return 0; }
  }

  let veil;
  function coverPage(){
    if (veil || !document.documentElement) return;
    const layer=veil=node('div');
    layer.style.cssText='position:fixed!important;inset:0!important;display:grid!important;place-items:center!important;background:#0d0d10!important;z-index:2147483647!important;color:#e50914!important;font:900 8vh Arial!important';
    layer.textContent='N';
    document.documentElement.append(layer);
    setTimeout(()=>{if (veil===layer) uncoverPage();},5000);
  }
  function uncoverPage(){veil?.remove();veil=null;}
  const transit='reytv.netflix.transition';
  function goTo(path){
    const url=new URL(path,location.origin);
    if (url.origin!==location.origin || !/^\/(browse|search)(\/|$)/.test(url.pathname)) return;
    saveSpot();
    if (url.href===location.href) {
      if (keyboard) closeKeyboard();
      highlight();
      return;
    }
    try { sessionStorage.setItem(transit,String(Date.now())); } catch {}
    coverPage();
    location.assign(url.href);
  }
  if (browse()) {
    try {
      if (Date.now()-Number(sessionStorage.getItem(transit))<10000) coverPage();
      sessionStorage.removeItem(transit);
    } catch {}
  }
  function openMenu(i=active){
    menu=clamp(i,sections.length-1);
    const b=nav.querySelector('[data-nav="'+menu+'"]');
    focus(b);
    reveal(nav,b,6);
  }
  function chooseSection(i){
    openMenu(i);
    if (i===1) { openKeyboard(); return; }
    if (i===active && currentPath()===routes[i].split('?')[0]) { highlight(); return; }
    goTo(sectionURLs()[i]);
  }
  function buildMenu() {
    routes=sectionURLs();
    active=Math.max(0,routes.findIndex((url,i)=>url.split('?')[0]===currentPath() || sections[i][1]===currentPath()));
    nav=node('nav','sidebar');
    nav.setAttribute('aria-label','Netflix');
    const logo=node('div','monogram');
    logo.setAttribute('aria-hidden','true');
    logo.append(node('i'));
    nav.append(logo);
    sections.forEach(([name,,,shape],i)=>{
      const b=button('nav-item','',()=>chooseSection(i));
      b.setAttribute('aria-label',name);
      b.dataset.nav=i;
      if (i===active) b.setAttribute('aria-current','page');
      const ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      path.setAttribute('d',shape);
      svg.append(path);
      b.append(svg,node('span','tag',name));
      nav.append(b);
    });
    return nav;
  }
  function menuKey(key) {
    if (key==='ArrowUp') openMenu(menu-1);
    if (key==='ArrowDown') openMenu(menu+1);
    if (key==='ArrowRight') highlight();
    if (key==='Enter') chooseSection(menu);
  }
  function openKeyboard() {
    if (keyboard) return;
    const pad = node('div','pad');
    const head = node('div','heading');
    const close = button('plain','Cerrar',closeKeyboard);
    head.append(node('h2','','Buscar en Netflix'),close);
    const output = node('output');
    keyboard = {pad,output,rows:[[close]],row:1,col:0,typed:false,value:query().slice(0,150)};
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
    keyboard.dialog=node('div','popup');
    keyboard.dialog.setAttribute('role','dialog');
    keyboard.dialog.setAttribute('aria-label','Buscar en Netflix');
    keyboard.dialog.setAttribute('aria-modal','true');
    root.append(keyboard.dialog);
    keyboard.dialog.replaceChildren(pad);
    keyboard.dialog.hidden = false;
    main.inert = nav.inert = true;
    updateOutput();
    focusKey(2,0);
  }
  function closeKeyboard() {
    keyboard.dialog.remove();
    keyboard = null;
    main.inert = nav.inert = false;
    if (menu>=0) openMenu(menu);
    else highlight();
  }
  function focusKey(r,c) {
    const kb = keyboard;
    kb.typed = false;
    kb.row = r;
    kb.col = c;
    const key = kb.rows[r][c];
    focus(key);
    reveal(kb.pad,key);
  }
  function updateOutput() {
    const kb = keyboard;
    kb.output.textContent = kb.value;
    kb.output.scrollLeft = kb.output.scrollWidth;
  }
  function edit(value,typed = false) {
    const kb = keyboard;
    if (value === 'Buscar') {
      const terms = kb.value.trim();
      if (terms) goTo('/search?q=' + encodeURIComponent(terms));
      return;
    }
    if (value === 'Limpiar') kb.value = '';
    else if (value === 'Borrar') kb.value = [...kb.value].slice(0,-1).join('');
    else if (kb.value.length < 150) kb.value += value === 'Espacio' ? ' ' : typed ? value : value.toLowerCase();
    kb.typed = typed;
    updateOutput();
  }
  function keyboardKey(key) {
    const kb = keyboard;
    const {rows,row,col} = kb;
    if (key === 'Backspace' && kb.typed) { edit('Borrar',true); return; }
    if (back.includes(key)) { closeKeyboard(); return; }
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

  const GRID='a[data-uia$="-card"],a[href*="jbv="],.title-card a[href],a.title-card[href],a[href^="/watch/"],a[href^="/title/"]';
  function entries(scope,selector,flat=false) {
    const items=[],seen=new Set();
    for (const a of scope.querySelectorAll(selector)) {
      if (a.closest('[hidden],[inert],header,nav,[role="dialog"],.previewModal--container') ||
          (flat && a.closest(ROW)) || (a.hasAttribute('href') && a.origin!==location.origin)) continue;
      const img=a.querySelector('img');
      const src=imageURL(img) || img?.dataset.src;
      if (!src) continue;
      const title=img.alt || label(a);
      const item={a,src,title,id:a.getAttribute('href') || title};
      const id=movieKey(item);
      if (id && seen.has(id)) continue;
      seen.add(id);
      items.push(item);
    }
    return items;
  }
  function collect() {
    const groups = [];
    if (special()) {
      const flat=entries(document,GRID,true);
      for (let i=0;i<flat.length;i+=columns())
        groups.push({items:flat.slice(i,i+columns()),heading:'',first:0,grid:true});
    }
    for (const row of document.querySelectorAll(ROW)) {
      const items=entries(row,CARD);
      if (items.length) groups.push({items, heading:clean(row.querySelector('h2')), first:0});
    }
    return groups;
  }
  function countSource(){
    return document.querySelectorAll(ROW).length + (special() ? document.querySelectorAll(GRID).length : 0);
  }

  // Cada fila tiene su propia ventana. Solo se crean las tarjetas que caben.
  // Arriba y abajo cambian exclusivamente la fila, nunca su primer elemento.
  function position(row, index, width) {
    const last = row.items.length - 1;
    index = clamp(index, last);
    row.first = clamp(Math.min(index, Math.max(row.first, index - width + 1)), last - width + 1);
    return index - row.first;
  }
  function selected(row) {
    return Math.min(row.items.length - 1, row.first + column);
  }
  function move(delta) {
    const row = rows[r];
    column = position(row, selected(row) + delta, columns());
    drawRow(row, r);
    highlight();
  }
  function pageRow(i, dir) {
    const row = rows[i];
    r = i;
    row.first = clamp(row.first + dir * columns(), row.items.length - columns());
    column = Math.min(column, columns() - 1, row.items.length - 1);
    drawRow(row, i);
    highlight();
  }
  function drawRow(row, i) {
    const width = columns();
    if (row.start === row.first && row.width === width) return;
    row.start = row.first;
    row.width = width;
    const strip = row.strip;
    strip.style.setProperty('--count',width);
    const tiles = row.items.slice(row.first, row.first + width).map((item, slot) => {
      const b = button('card','', () => {
        r = i;
        column = slot;
        highlight();
        openCard();
      });
      b.dataset.r = i;
      b.dataset.c = row.first + slot;
      const cover = node('div','cover');
      cover.append(photo(item.src));
      b.append(cover,node('span','caption',item.title || 'Sin título'));
      return b;
    });
    const rail = node('div','rail');
    for (const dir of [-1,1]) {
      const arrow = button('arrow ' + (dir < 0 ? 'prev' : 'next'),'',() => pageRow(i,dir));
      arrow.setAttribute('aria-label',dir < 0 ? 'Anteriores' : 'Siguientes');
      arrow.hidden = dir < 0 ? row.first === 0 : row.first + width >= row.items.length;
      rail.append(arrow);
    }
    strip.replaceChildren(...tiles,rail);
  }
  function focus(el) {
    if (!el) return;
    const old = root.querySelector('[data-selected]');
    old?.removeAttribute('data-selected');
    if (old) old.tabIndex = -1;
    el.dataset.selected = '';
    el.tabIndex = 0;
    el.focus({preventScroll:true});
  }
  function reveal(viewport, el, space = 12) {
    const area = viewport.getBoundingClientRect(), box = el.getBoundingClientRect();
    if (box.top < area.top + space) viewport.scrollTop += box.top - area.top - space;
    else if (box.bottom > area.bottom - space) viewport.scrollTop += box.bottom - area.bottom + space;
  }
  function highlight() {
    if (!rows.length) { openMenu(active); return; }
    menu=-1;
    const row = rows[r];
    focus(row.strip.children[selected(row)-row.first]);
    if (r === 0) main.scrollTop = 0;
    else reveal(main, row.group);
    if (row.grid && r>=rows.length-2) {
      const last=rows.at(-1).items.at(-1).a;
      if (last.isConnected && last.getBoundingClientRect().bottom>innerHeight)
        last.scrollIntoView({block:'end',behavior:'instant'});
    }
  }
  function resize() {
    if (!host || !rows.length || keyboard) return;
    if (!detail && rows.some(row=>row.grid) && rows[0].width!==columns()) {
      const prev=menu;
      saved=remember();close();render();
      if (prev>=0 && host) openMenu(prev);
      return;
    }
    const target = selected(rows[r]);
    for (const [i,row] of rows.entries()) {
      row.first = clamp(row.first,row.items.length-columns());
      if (i === r) column = position(row,target,columns());
      drawRow(row,i);
    }
    if (!detail && menu<0) highlight();
  }
  function remember() {
    if (!rows.length) return null;
    return {page,top:main.scrollTop,heading:rows[r].heading,id:rows[r].items[selected(rows[r])].id,
      headings:rows.map(row => row.heading),starts:rows.map(row => row.first)};
  }
  function render(groups = collect()) {
    rows = groups;
    if (!rows.length && !special()) return;
    sourceCount=countSource();
    page = base();
    host = node('div');
    host.id = 'reytv-native-catalog';
    root = host.attachShadow({mode:'open'});
    const header = node('header');
    menu=-1;
    buildMenu();
    const heading=active===1 && query() ? 'Resultados para «'+query()+'»' : sections[active][0];
    if (active!==0) header.append(node('span','',heading));
    main = node('main');
    sheet = node('div','sheet');
    sheet.hidden = true;
    sheet.setAttribute('role','dialog');
    sheet.setAttribute('aria-modal','true');
    root.append(node('style','',css),nav,header,main,sheet);
    r = column = 0;
    if (saved?.page === page) {
      const i = rows.findIndex(row => row.heading === saved.heading &&
        row.items.some(item => item.id === saved.id));
      if (i >= 0) {
        r = i;
        rows.forEach((row,j) => {
          if (row.heading === saved.headings[j]) row.first = clamp(saved.starts[j],row.items.length-columns());
        });
        column = position(rows[r], rows[r].items.findIndex(item => item.id === saved.id),columns());
      }
    }
    const previousTop = saved?.page === page ? saved.top : restoreSpot();
    saved = null;
    const linked = jbv();
    if (linked && rows.length) {
      const matches = item => item.a.href && new URL(item.a.href).searchParams.get('jbv') === linked;
      const index = rows.findIndex(row => row.items.some(matches));
      if (index >= 0 && !matches(rows[r].items[selected(rows[r])])) {
        r = index;
        column = position(rows[r],rows[r].items.findIndex(matches),columns());
      }
    }
    rows.forEach((row,i) => {
      row.group = node('section','group');
      row.strip = node('div','strip');
      if (row.heading) row.group.append(node('h2','',row.heading));
      row.group.append(row.strip);
      main.append(row.group);
      drawRow(row,i);
      let distance = 0, last = 0;
      row.strip.addEventListener('wheel',e => {
        const delta = e.deltaX || (e.shiftKey ? e.deltaY : 0);
        if (!delta || (!e.shiftKey && Math.abs(delta) < Math.abs(e.deltaY))) return;
        e.preventDefault();
        if (e.timeStamp - last > 180 || Math.sign(delta) !== Math.sign(distance)) distance = 0;
        last = e.timeStamp;
        distance += delta;
        if (Math.abs(distance) >= 60) {
          r = i;
          move(Math.sign(distance));
          distance = 0;
        }
      }, {passive:false});
    });
    if (!rows.length) {
      const empty=node('div','empty','Cargando…');
      empty.setAttribute('role','status');
      main.append(empty);
      setTimeout(()=>{
        if (empty.isConnected) empty.textContent=active===1 ? 'Sin resultados. Prueba otra búsqueda.' :
          active===4 ? 'No se encontraron títulos en Mi lista.' : 'No se encontraron títulos.';
      },1800);
    }
    lock = node('style','','html:has(> #reytv-native-catalog){overflow:hidden!important}');
    document.head.append(lock);
    document.documentElement.append(host);
    main.scrollTop = previousTop;
    highlight();
    uncoverPage();
  }

  // Solo enlazar acciones de la ficha activa, nunca un botón «Play» del
  // destacado, una recomendación o un episodio distinto al que se eligió.
  const isWatch = el => el?.matches('a[href]') && el.origin === location.origin && /^\/watch\//.test(el.pathname);
  const closeSelector = '.previewModal--close,[data-uia="previewModal-close"],[data-uia="close-button"],[data-uia="preview-modal-close"]';
  function closeControl(scope) {
    return findVisible(scope,closeSelector) || [...scope.querySelectorAll(ACTION)].find(el =>
      usable(el) && /^(cerrar|close)(\b|$)/i.test(label(el)));
  }
  function preview() {
    const container = findVisible(document,PREVIEW);
    const modal = dialog();
    if (container) return container.closest(DIALOG) || container;
    if (modal && (jbv() || modal.querySelector('[data-uia="play-button"],a[href*="/watch/"],.episodeSelector'))) return modal;
    // Algunos diseños de /browse?jbv usan un panel sin role="dialog".
    if (jbv()) {
      const close = findVisible(document,closeSelector);
      for (let e = close?.parentElement; e && e !== document.body; e = e.parentElement) {
        if (e.querySelector(ROW)) break;
        if (e.querySelector('a[href*="/watch/"],[data-uia="play-button"],.episodeSelector')) return e;
      }
    }
    return null;
  }
  function readPreview(scope) {
    const inside = selector => scope.querySelector(selector);
    const words = selector => clean(inside(selector));
    const controls = [...scope.querySelectorAll(ACTION)].filter(el =>
      !el.closest(EPISODE + ',.more-like-this-container,.titleCard--container,[data-uia*="more-like-this"],[data-uia*="trailer"]') && usable(el));
    const play = controls.find(el => el.matches('[data-uia="play-button"],[data-uia="resume-button"],.playLink') ||
      /^(reproducir|reanudar|continuar viendo|play|resume|ver ahora)(\s|$)/i.test(label(el))) ||
      controls.find(isWatch);
    const list = controls.find(el => el.matches('[data-uia*="my-list"],[data-uia="add-to-my-list"]') ||
      /mi lista|my list/i.test(label(el)));
    const season = controls.find(el => el.matches('[data-uia="season-selector"],[data-uia="episode-selector-dropdown"],.episodeSelector .dropdown-toggle') ||
      /^(temporada|season|parte|part)\s+\d/i.test(label(el))) ||
      findVisible(scope,'.episodeSelector .dropdown-toggle,.episodeSelector-dropdown .dropdown-toggle');
    const episodes = [];
    for (const entry of scope.querySelectorAll(EPISODE)) {
      if (!visible(entry) || entry.parentElement.closest(EPISODE)) continue;
      const target = entry.matches(ACTION) ? entry :
        entry.querySelector('a[href*="/watch/"],[data-uia="play-button"],button[aria-label*="eproducir"]') || entry;
      if (!usable(target)) continue;
      const get = selector => clean(entry.querySelector(selector));
      const title = get('.titleCard-title_text,.titleCard-title .title,[data-uia="episode-title"],h3,h4') ||
        entry.getAttribute('aria-label') || entry.querySelector('img')?.alt || 'Episodio ' + (episodes.length + 1);
      episodes.push({
        target, title,
        number:get('.titleCardList--number,[data-uia="episode-number"]') || String(episodes.length + 1),
        description:get('.titleCard-synopsis,[data-uia="episode-synopsis"],p'),
        duration:get('.duration,[data-uia="episode-duration"]'),
        src:imageURL(entry.querySelector('img'))
      });
    }
    const progress = inside('[role="progressbar"],progress,.progress-bar > span,.progress-bar > div');
    const time = words('.progress-summary,.progress-completed-text,[data-uia="progress-text"],.progress-bar-label') ||
      clean(scope).match(/\b\d+\s+(?:de|of)\s+\d+\s*min\b/i)?.[0] || '';
    const mins = time.match(/(\d+)\s+(?:de|of)\s+(\d+)/i);
    let percent = null;
    if (mins && Number(mins[2])) percent = 100 * Number(mins[1]) / Number(mins[2]);
    else if (progress?.hasAttribute('aria-valuenow')) {
      percent = 100 * Number(progress.getAttribute('aria-valuenow')) / (Number(progress.getAttribute('aria-valuemax')) || 100);
    } else if (progress?.matches('progress')) percent = progress.position * 100;
    else if (progress?.style.width.endsWith('%')) percent = parseFloat(progress.style.width);
    const art = inside('img.previewModal--poster,.previewModal--player_container img.videoMerchPlayer--boxart,.videoMerchPlayer--boxart-wrapper img,img[data-uia="hero-image"],img[data-uia="billboard-image"],.previewModal--player_container img:not([class*="logo" i])');
    const description = inside('[data-uia="title-info-synopsis"],[data-uia="synopsis"],.previewModal--synopsis,.previewModal--detailsMetadata-left p,.previewModal--detailsMetadata p') ||
      [...scope.querySelectorAll('p')].find(el => !el.closest(EPISODE + ',.more-like-this-container') && clean(el).length > 32);
    const synopsis = clean(description);
    const heading = words('[data-uia="episode-name"],.previewModal--episodeTitle,.previewModal--detailsMetadata-left h3');
    const meta = [...new Set([...scope.querySelectorAll('.year,.duration,.maturity-number,[data-uia="year"],[data-uia="duration"],[data-uia="maturity-rating"],[data-uia="season-count"]')]
      .filter(el => !el.closest(EPISODE + ',.more-like-this-container,.titleCard--container'))
      .map(clean).filter(t => t && t.length < 40))].slice(0,4);
    return {
      play, list, season, episodes, time, percent, synopsis, meta,
      heading:heading && heading !== detail.item.title ? heading : '',
      art:imageURL(art) || inside('video[poster]')?.poster,
      resume:/reanudar|resume|continuar/i.test(label(play)) || !!time || percent > 0,
      listed:list?.getAttribute('aria-pressed') === 'true' || /quitar|eliminar|remove/i.test(label(list)),
      seasonName:clean(season) || label(season)
    };
  }
  function addControl(parent, key, text, action, cls = '') {
    const b = button('action ' + cls,text,action);
    b.dataset.key = key;
    parent.append(b);
    return b;
  }
  function putFocus(b, scroll = true) {
    if (!b) return;
    focus(b);
    if (!scroll) return;
    const menu = b.closest('.list');
    if (menu) reveal(menu,b);
    else if (b.closest('.actions') && b.getBoundingClientRect().bottom + sheet.scrollTop < sheet.clientHeight - 12)
      sheet.scrollTop = 0;
    else reveal(sheet,b,18);
  }
  function showDetails(data = {}) {
    // Netflix suele reemplazar nodos durante la carga. Las acciones leen la
    // última referencia viva, aunque su texto e imagen sigan siendo idénticos.
    const d = detail;
    d.data = data;
    const signature = JSON.stringify([data,d.failed,d.choices?.map(label)],(_,v) => v instanceof Element ? true : v);
    if (signature === d.signature) return;
    d.signature = signature;
    const last = sheet.querySelector('[data-selected]')?.dataset.key;
    const top = sheet.scrollTop;
    const series = !!(data.season || data.episodes?.length);
    const hero = node('div',series ? 'hero series' : 'hero');
    const art = photo(data.art || d.item.src,'art');
    if (data.art) art.onerror = () => { art.onerror = null; art.src = d.item.src; };
    const brand = node('div','brand');
    brand.append(node('strong','','NETFLIX'), node('span','','ReyTV'));
    const title = d.item.title || 'Detalles';
    sheet.setAttribute('aria-label',title);
    hero.append(art,brand,node('h1','',title));
    if (data.meta?.length) {
      const meta = node('div','meta');
      data.meta.forEach(t => meta.append(node('span',/^(\d+\+|TV-|[A-Z]{1,3}-?\d*$)/.test(t) ? 'rating' : '',t)));
      hero.append(meta);
    }
    if (data.heading) hero.append(node('h3','subtitle',data.heading));
    if (data.synopsis) hero.append(node('p','summary',data.synopsis));
    if (data.time || data.percent > 0) {
      const progress = node('div','progress');
      if (Number.isFinite(data.percent) && data.percent >= 0) {
        const meter = node('div','meter'), bar = node('i');
        bar.style.width = clamp(data.percent,100) + '%';
        meter.append(bar);
        progress.append(meter);
      }
      if (data.time) progress.append(node('span','',data.time));
      hero.append(progress);
    }
    const actions = node('div','actions');
    actions.dataset.line = '';
    if (data.play) {
      addControl(actions,'play',data.resume ? 'Reanudar' : 'Reproducir',() => forward(detail.data.play),'play primary');
    } else if (!series) {
      const status = node('p','summary',d.failed ? 'No se encontró el control de reproducción.' : 'Cargando ficha…');
      status.setAttribute('role','status');
      hero.append(status);
    }
    if (series) addControl(actions,'episodes','Episodios',() => putFocus(sheet.querySelector('.episodes button')),'more');
    if (data.list) addControl(actions,'list', data.listed ? '✓ Mi lista' : '+ Mi lista',() => forward(detail.data.list));
    if (d.failed) addControl(actions,'native','Ver en Netflix',() => turnOff());
    addControl(actions,'back','Volver',goBack,'back');
    hero.append(actions);
    const content = [hero];
    if (series) {
      const list = node('section','episodes');
      const head = node('div','episode-head');
      head.append(node('h2','','Episodios'));
      if (data.season) {
        head.dataset.line = '';
        addControl(head,'season',data.seasonName || 'Temporadas',openSeasons,'more');
      }
      list.append(head);
      data.episodes.forEach((episode,i) => {
        const b = button('episode','',() => forward(detail.data.episodes[i].target));
        b.dataset.key = 'episode-' + i;
        b.dataset.line = '';
        const text = node('div');
        text.append(node('b','',episode.title));
        if (episode.description) text.append(node('p','',episode.description));
        b.append(node('span','number',episode.number));
        if (episode.src) b.append(photo(episode.src));
        b.append(text);
        if (episode.duration) b.append(node('span','duration',episode.duration));
        list.append(b);
      });
      content.push(list);
    }
    if (d.choices?.length) {
      const popup = node('div','popup'), choices = node('div','list');
      choices.append(node('h2','','Temporadas'));
      d.choices.forEach((el,i) => {
        const choice = addControl(choices,'choice-' + i,label(el),() => chooseSeason(i));
        choice.className = 'choice';
        choice.dataset.line = '';
      });
      popup.append(choices);
      content.push(popup);
    }
    sheet.replaceChildren(...content);
    sheet.scrollTop = top;
    const keep = last && sheet.querySelector('[data-key="'+last+'"]');
    const target = (d.choices ? sheet.querySelector('.list button') : null) ||
      (keep && (last !== 'back' || d.navigated) ? keep : actions.firstElementChild);
    putFocus(target);
  }

  function hint(message) {
    root.querySelector('.hint')?.remove();
    const el = node('div','hint',message);
    el.setAttribute('role','status');
    root.append(el);
    setTimeout(() => el.remove(),4000);
  }
  function forward(target) {
    if (!target?.isConnected || target.closest('form,:disabled,[aria-disabled=true]') ||
        (target.matches('a[href]') && target.origin !== location.origin)) {
      hint('Este control cambió. Vuelve a intentarlo.');
      schedule();
      return;
    }
    target.click();
    schedule();
  }
  function openSeasons() {
    const d = detail;
    if (d.selecting) return;
    d.selecting = true;
    forward(d.data.season);
    setTimeout(() => {
      if (detail !== d || !d.selecting || d.choices) return;
      cancelSeasons();
      hint('No se pudieron leer las temporadas. F9 abre Netflix.');
    },1800);
  }
  function cancelSeasons() {
    const d = detail;
    d.selecting = false;
    d.choices = null;
    if (d.data.season?.isConnected && d.data.season.getAttribute('aria-expanded') !== 'false')
      d.data.season.click();
    showDetails(d.data);
    putFocus(sheet.querySelector('[data-key=season]'));
  }
  function chooseSeason(i) {
    const d = detail;
    const choice = d.choices[i];
    d.selecting = false;
    d.choices = null;
    forward(choice);
    showDetails(d.data);
    putFocus(sheet.querySelector('[data-key=season]'));
  }
  function navigateDetail(key) {
    const d = detail;
    const target = sheet.querySelector('[data-selected]');
    if (!target) return;
    if (key === 'Enter') {
      if (!d.selecting || d.choices) target.click();
      return;
    }
    if (d.selecting && !d.choices) return;
    d.navigated = true;
    const dir = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1;
    const line = target.closest('[data-line]');
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      if (line !== target) {
        const controls = [...line.querySelectorAll('button')];
        putFocus(controls[controls.indexOf(target)+dir]);
      }
      return;
    }
    const area = d.choices ? sheet.querySelector('.list') : sheet;
    const lines = [...area.querySelectorAll('[data-line]')];
    const next = lines[lines.indexOf(line) + dir];
    if (line === sheet.querySelector('.actions')) d.action = target.dataset.key;
    if (next) putFocus(next.matches('button') ? next :
      next.querySelector('[data-key="' + d.action + '"]') || next.querySelector('button'));
    else if (!d.choices && dir < 0) sheet.scrollTop = 0;
  }

  function openCard(linked = false) {
    if (detail) return;
    const row = rows[r], item = row.items[selected(row)];
    if (!item.a.isConnected) {
      const fresh = collect().find(group => group.heading === row.heading);
      const match = fresh?.items.find(entry => entry.id === item.id && entry.title === item.title);
      if (!match) { hint('El catálogo cambió. Actualiza Netflix.'); return; }
      item.a = match.a;
    }
    const d = detail = {item, origin:location.href, depth:history.length, started:performance.now()};
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,
      attributes:true,attributeFilter:['aria-label','aria-pressed','aria-expanded','aria-hidden','src']});
    main.inert = nav.inert = true;
    sheet.hidden = false;
    sheet.scrollTop = 0;
    if (linked) {
      d.link = jbv();
      syncDetail();
      return;
    }
    if (isWatch(item.a)) {
      // Un enlace directo no se pulsa al abrir la ficha, solo al confirmar.
      showDetails({play:item.a, resume:item.a.dataset.uia === 'progress-card'});
      d.direct = true;
      return;
    }
    showDetails();
    forward(item.a);
  }
  function returnToRow() {
    observer.disconnect();
    detail = null;
    sheet.hidden = true;
    sheet.replaceChildren();
    main.inert = nav.inert = false;
    highlight();
  }
  function goBack() {
    const d = detail;
    if (d.selecting) { cancelSeasons(); return; }
    if (d.closing) return;
    const scope = preview();
    const close = scope && closeControl(scope);
    d.closing = performance.now();
    if (close) close.click();
    else if (jbv() && d.origin !== location.href && history.length > d.depth) history.back();
    else if (scope || jbv()) {
      // Dejar que el manejador de la página resuelva Escape si cambió el botón.
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    }
    if (!scope && !jbv() && (d.direct || d.failed)) returnToRow();
    schedule();
  }
  function syncDetail() {
    const d = detail;
    const scope = preview();
    const now = performance.now();
    const modal = dialog();
    if ((modal && modal !== scope && !scope?.contains(modal) && !modal.contains(scope) && !d.selecting) ||
        (scope && findVisible(scope,'input,textarea,[contenteditable=true]'))) {
      close();
      return;
    }
    if (d.closing) {
      if (!scope && !jbv() && (d.scope || d.link || now-d.closing > 500)) returnToRow();
      else if (scope && !d.scope) {
        d.scope = scope;
        closeControl(scope)?.click();
      } else if (now-d.closing > 1800) turnOff();
      return;
    }
    if (d.link && !jbv() && !scope) { returnToRow(); return; }
    if (jbv()) d.link = jbv();
    if (d.direct && !scope && !d.scope && !d.link) return;
    if (scope) {
      d.scope = scope;
      if (d.selecting) {
        const options = [...scope.querySelectorAll(
          '.episodeSelector .dropdown-menu li,.episodeSelector-dropdown li,[role=listbox] [role=option],[role=menu] [role=menuitem],.episodeSelector [role=option]')].filter(usable);
        if (options.length) d.choices = options;
      }
      const data = readPreview(scope);
      d.failed = !data.play && now-d.started > 4500;
      showDetails(data);
    } else if (d.scope && !jbv()) returnToRow();
    else if (!d.failed && now-d.started > 4500) {
      d.failed = true;
      showDetails();
    }
  }
  function close() {
    observer.disconnect();
    host?.remove();
    lock?.remove();
    rows = [];
    menu=-1;nav=keyboard=null;
    host = root = main = sheet = lock = detail = null;
  }
  function turnOff() {
    disabled = true;
    close();
  }
  function sync() {
    frame = 0;
    if (!document.body || !document.head) return;
    if (!browse() || document.fullscreenElement || profile() || dialog() || findVisible(document,'input[type=password]')) uncoverPage();
    if (!browse() || document.fullscreenElement || profile()) {
      if (host && /^\/watch\//.test(location.pathname)) {
        saved = remember();
      } else if (!/^\/watch\//.test(location.pathname)) saved = null;
      if (host) close();
      disabled = false;
      return;
    }
    if (page !== base() && (!detail || !jbv())) {
      if (host) close();
      disabled = false;
      page = base();
    }
    if (disabled) return;
    if (detail) { syncDetail(); return; }
    const linked = jbv();
    const panel = linked && preview();
    if (panel && !findVisible(panel,'input,textarea,[contenteditable=true]')) {
      const groups = collect();
      const card = groups.some(row => row.items.some(item =>
        item.a.href && new URL(item.a.href).searchParams.get('jbv') === linked));
      if (card) {
        if (host) { saved = remember(); close(); }
        render(groups);
        openCard(true);
        return;
      }
    }
    if (dialog() || jbv() || findVisible(document,PREVIEW) || findVisible(document,'input[type=password]')) {
      if (host) close();
      return;
    }
    if (keyboard) return;
    if (!host && (!document.activeElement?.closest(EDITING) ||
        (currentPath()==='/search' && document.activeElement?.matches('input[type=search],input[name=q],.searchInput input')))) render();
    else if (host && (countSource()!==sourceCount || !rows.length ||
             !rows[r].items[selected(rows[r])].a.isConnected)) {
      const fresh=collect();
      if (fresh.length || (special() && rows.length)) {
        const prev=rows.length ? menu : -1;
        saved=remember();close();render(fresh);
        if (prev>=0 && host) openMenu(prev);
      }
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
        !browse() || document.fullscreenElement || e.target.closest?.(EDITING) ||
        e.target.closest?.('.watch-video,[data-uia="player"]')) return;
    if (e.key === 'F9') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (host) turnOff();
      else { disabled = false; sync(); }
      return;
    }
    if (!host || profile()) return;
    const isBack = back.includes(e.key);
    if (!arrows.includes(e.key) && !isBack && !['Enter','F6','Tab',' ','/'].includes(e.key) &&
        !(keyboard && e.key.length===1)) return;
    if (!e.isTrusted && e.key === 'Escape' && detail?.closing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat && !arrows.includes(e.key) && !(keyboard && e.key==='Backspace')) return;
    if (keyboard) { keyboardKey(e.key); return; }
    if (e.key==='/' && !detail) { openKeyboard(); return; }
    if (e.key === 'F6') {
      hint('ReyTV Experience ' + version + ' · ' + innerWidth + ' × ' + innerHeight +
        ' · ' + rows.length + ' filas · ' + rows.reduce((n,row) => n + row.items.length,0) +
        ' tarjetas · ' + (detail ? 'Ficha' : menu>=0 ? 'Menú' : 'Fila ' + (r+1) + ' · Columna ' + (selected(rows[r])-rows[r].first+1)));
      return;
    }
    if (isBack) {
      if (detail) goBack();
      else if (menu<0) openMenu();
      else if (active!==0) goTo('/browse');
      else highlight();
      return;
    }
    const key = e.key === ' ' ? 'Enter' : e.key === 'Tab' ? (e.shiftKey ? 'ArrowLeft' : 'ArrowRight') : e.key;
    if (detail) { if (!detail.closing) navigateDetail(key); return; }
    if (menu>=0) { menuKey(key); return; }
    if ((key==='ArrowLeft' && selected(rows[r])===0) || (key==='ArrowUp' && r===0)) {
      openMenu();return;
    }
    if (key === 'Enter') { openCard(); return; }
    if (key === 'ArrowLeft' || key === 'ArrowRight') move(key === 'ArrowLeft' ? -1 : 1);
    else {
      r = clamp(r + (key === 'ArrowUp' ? -1 : 1),rows.length - 1);
      highlight();
    }
  },true);

  // Observar solo mientras la ficha está activa. Las mutaciones de la propia
  // presentación viven en el Shadow DOM y no realimentan al observador.
  const observer = new MutationObserver(() => { if (detail) schedule(); });
  addEventListener('resize',resize);
  addEventListener('popstate',schedule);
  window.navigation?.addEventListener('currententrychange',schedule);
  addEventListener('pagehide',()=>{saveSpot();close();uncoverPage();});
  document.addEventListener('DOMContentLoaded',schedule,{once:true});
  addEventListener('pageshow',schedule);
  setInterval(schedule,1000);
  schedule();
})();

/* Local developer inspector: no storage, cookies, scripts or network requests. */
(()=>{
function inspect(){
 const clean=e=>({tag:e.tagName,role:e.getAttribute('role'),uia:e.getAttribute('data-uia'),classes:e.className?.baseVal||String(e.className||''),rect:(()=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)})(),image:e.tagName==='IMG',background:getComputedStyle(e).backgroundImage!=='none',children:[...e.children].slice(0,30).map(x=>({tag:x.tagName,uia:x.getAttribute('data-uia'),role:x.getAttribute('role'),classes:String(x.className||'')}))});
 const rows=[...document.querySelectorAll('section[data-uia^="carousel-row"],[data-uia="carousel-scroller"]')];
 const modal=document.querySelector('.previewModal--container,[data-uia="preview-modal"],[role="dialog"],[aria-modal="true"]');
 const detail=modal?{structure:clean(modal),descendants:[...modal.querySelectorAll('*')].slice(0,240).map(clean)}:null;
 const report={path:location.pathname,detail,viewport:[innerWidth,innerHeight],rows:rows.slice(0,30).map(e=>({structure:clean(e),descendants:[...e.querySelectorAll('*')].slice(0,180).map(clean)})),images:[...document.images].slice(0,100).map(clean),actions:[...document.querySelectorAll('a,button,[role=button],[tabindex]')].slice(0,150).map(clean)};
 const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='reytv-netflix-inspection.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function panel(){if(document.getElementById('reytv-dev-inspector'))return;const b=document.createElement('button');b.id='reytv-dev-inspector';b.textContent='Exportar diagnóstico ReyTV';b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;background:#222;color:white;border:2px solid white;padding:14px;border-radius:8px;font:16px Arial';b.onclick=()=>{inspect();b.remove();};document.documentElement.append(b);}
addEventListener('keydown',e=>{if(e.key==='F8'){e.preventDefault();e.stopImmediatePropagation();panel();}},true);
})();
