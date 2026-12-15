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

/* ReyTV native catalogue: independent presentation, original actions. */
(()=>{
 let host,root,rows=[],r=0,c=0,disabled=false,url=location.href;
 const eligible=()=>/^\/browse(?:\/|$)/.test(location.pathname)&&!document.querySelector('.profiles-gate-container')&&![...document.querySelectorAll('[aria-modal=true]')].some(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility==='visible');
 let previousOverflow=''; function close(){if(host)document.documentElement.style.overflow=previousOverflow;host?.remove();host=root=null;}
 function collect(){
 const groups=[];
 for(const row of document.querySelectorAll('section[data-uia^="carousel-row-section"],section.carousel-row')){
   const items=[];
   for(const a of row.querySelectorAll('a[data-uia="standard-card"],a[data-uia="progress-card"],a[data-uia$="-card"]')){
     const img=a.querySelector('img');
     const src=img?.currentSrc||img?.src;
     if(!src||items.some(x=>x.a===a))continue;
     items.push({a,src,title:img.alt||a.getAttribute('aria-label')||''});
   }
   if(items.length){items.heading=row.querySelector('h2')?.textContent?.trim()||'';groups.push(items);}
 }
 return groups;
 }
 function paint(){root.querySelector('[data-selected]')?.removeAttribute('data-selected');const el=root.querySelector('[data-r="'+r+'"][data-c="'+c+'"]');if(el){el.setAttribute('data-selected','');const track=el.parentElement, main=root.querySelector('main'), group=track.parentElement; const left=el.offsetLeft-12,right=left+el.offsetWidth+24; if(left<track.scrollLeft)track.scrollLeft=left;else if(right>track.scrollLeft+track.clientWidth)track.scrollLeft=right-track.clientWidth; const box=group.getBoundingClientRect(), viewport=main.getBoundingClientRect(); if(r===0)main.scrollTop=0;else if(box.top<viewport.top+8)main.scrollTop+=box.top-viewport.top-8;else if(box.bottom>viewport.bottom-8)main.scrollTop+=box.bottom-viewport.bottom+8;}}
 function activate(item){disabled=true;close();if(item?.a.isConnected)item.a.click();}
 function render(){
 rows=collect();if(!rows.length)return;
 host=document.createElement('div');host.id='reytv-native-catalog';host.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#101012';
 root=host.attachShadow({mode:'open'});
 root.innerHTML='<style>:host{color:#fff;font:18px Arial,sans-serif;display:flex;flex-direction:column;background:radial-gradient(ellipse at 15% 0%,#29151a 0%,#101012 55%)}*{box-sizing:border-box}header{flex:none;display:flex;gap:24px;align-items:center;height:76px;padding:0 3.5vw;background:transparent}main{flex:1;min-height:0;overflow:auto;padding:8px 3.5vw 32px;scrollbar-width:none}strong{color:#e50914;font-size:30px;letter-spacing:-1px}small{color:#999;font-size:13px;margin-left:auto}h2{font-size:clamp(18px,1.65vw,28px);font-weight:600;letter-spacing:-.4px;margin:0 12px 4px}.group{position:relative;margin-bottom:14px}section{position:relative;display:flex;gap:16px;overflow-x:auto;overflow-y:hidden;padding:12px 12px 16px;scrollbar-width:none;scroll-padding-inline:12px}button[data-r]{position:relative;flex:0 0 calc((100% - 64px)/5);background:transparent;border:0;color:white;padding:0;border-radius:10px;text-align:left;cursor:pointer;min-width:0;align-self:flex-start}img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:8px;background:#252529}span{display:block;padding:9px 2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:clamp(12px,1.05vw,18px);color:#aaa;font-weight:500}[data-selected]{outline:none;z-index:1}[data-selected] img{outline:3px solid white;outline-offset:3px;box-shadow:0 5px 12px #0008}[data-selected] span{color:white}button:hover img{filter:brightness(1.12)}.arrow{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:32px;height:52px;border:1px solid #ffffff35;border-radius:8px;background:#18181be8;color:white;font-size:30px;cursor:pointer;padding:0;line-height:1}.prev{left:-28px}.next{right:-28px}.arrow[hidden]{display:none}</style><header><strong>NETFLIX</strong><small>ReyTV · F9</small></header><main></main>';
 const main=root.querySelector('main');
 rows.forEach((items,i)=>{const group=document.createElement('div');group.className='group';const section=document.createElement('section');if(items.heading){const h=document.createElement('h2');h.textContent=items.heading;group.append(h);}items.forEach((item,j)=>{const b=document.createElement('button');b.dataset.r=i;b.dataset.c=j;const im=document.createElement('img');im.src=item.src;im.alt=item.title;b.append(im);if(item.title){const label=document.createElement('span');label.textContent=item.title;b.append(label);}b.onclick=()=>activate(item);section.append(b);});group.append(section);main.append(group);const arrows=[-1,1].map(dir=>{const btn=document.createElement('button');btn.className='arrow '+(dir<0?'prev':'next');btn.textContent=dir<0?'‹':'›';btn.setAttribute('aria-label',dir<0?'Anterior':'Siguiente');btn.onclick=()=>{r=i;c=Math.max(0,Math.min(items.length-1,Math.round(section.scrollLeft/(section.firstElementChild.offsetWidth+16))+dir*5));paint();};group.append(btn);return btn;});const update=()=>{arrows[0].hidden=section.scrollLeft<2;arrows[1].hidden=section.scrollLeft+section.clientWidth>=section.scrollWidth-2;};section.addEventListener('scroll',update);new ResizeObserver(update).observe(section);requestAnimationFrame(update);});
 previousOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';document.body.append(host);r=c=0;paint();
 }
 addEventListener('keydown',e=>{
 if(e.key==='F9'){e.preventDefault();e.stopImmediatePropagation();if(host){disabled=true;close();}else{disabled=false;render();if(!host)alert('ReyTV: '+collect().length+' filas disponibles');}return;}
 if(!host||e.ctrlKey||e.altKey||e.metaKey)return;
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape','F6'].includes(e.key))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(e.key==='Escape'){disabled=true;close();return;}
 if(e.key==='F6'){const d=document.createElement('div');d.style.cssText='position:fixed;bottom:20px;left:40px;background:#333;padding:15px';d.textContent='Experience 1.0.5 · catálogo propio · '+rows.length+' filas · '+rows.reduce((n,x)=>n+x.length,0)+' tarjetas';root.append(d);setTimeout(()=>d.remove(),5000);return;}
 if(e.key==='Enter'){if(!e.repeat)activate(rows[r][c]);return;}
 if(e.key==='ArrowLeft')c=Math.max(0,c-1);
 if(e.key==='ArrowRight')c=Math.min(rows[r].length-1,c+1);
 if(e.key==='ArrowUp')r=Math.max(0,r-1);
 if(e.key==='ArrowDown')r=Math.min(rows.length-1,r+1);
 c=Math.min(c,rows[r].length-1);paint();
 },true);
 setInterval(()=>{if(url!==location.href){close();url=location.href;disabled=false;}if(!eligible()){if(!host)return;if(!/^\/browse(?:\/|$)/.test(location.pathname))close();return;}if(!host&&!disabled)render();},1500);
})();

/* Local developer inspector: no storage, cookies, scripts or network requests. */
(()=>{
function inspect(){
 const clean=e=>({tag:e.tagName,role:e.getAttribute('role'),uia:e.getAttribute('data-uia'),classes:e.className?.baseVal||String(e.className||''),rect:(()=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round)})(),image:e.tagName==='IMG',background:getComputedStyle(e).backgroundImage!=='none',children:[...e.children].slice(0,30).map(x=>({tag:x.tagName,uia:x.getAttribute('data-uia'),role:x.getAttribute('role'),classes:String(x.className||'')}))});
 const rows=[...document.querySelectorAll('section[data-uia^="carousel-row"],[data-uia="carousel-scroller"]')];
 const report={path:location.pathname,viewport:[innerWidth,innerHeight],rows:rows.slice(0,30).map(e=>({structure:clean(e),descendants:[...e.querySelectorAll('*')].slice(0,180).map(clean)})),images:[...document.images].slice(0,100).map(clean),actions:[...document.querySelectorAll('a,button,[role=button],[tabindex]')].slice(0,150).map(clean)};
 const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='reytv-netflix-inspection.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function panel(){if(document.getElementById('reytv-dev-inspector'))return;const b=document.createElement('button');b.id='reytv-dev-inspector';b.textContent='Exportar diagnóstico ReyTV';b.style.cssText='position:fixed;right:20px;bottom:20px;z-index:2147483647;background:#222;color:white;border:2px solid white;padding:14px;border-radius:8px;font:16px Arial';b.onclick=()=>{inspect();b.remove();};document.body.append(b);}
addEventListener('keydown',e=>{if(e.key==='F8'){e.preventDefault();e.stopImmediatePropagation();panel();}},true);
})();
