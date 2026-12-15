// ReyTV Experience: navegación espacial local de catálogos, sin cookies ni APIs de cuentas.
// No manipula el reproductor, la autenticación, el DRM ni el contenido de los formularios.
(() => {
  let current=null, selectedUrl="", badge=null, badgeTimer=null, temporaryTab=null;
  const outline=document.createElement('style');
  outline.textContent='[data-reytv-focus]{outline:5px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 9px #06182199!important;border-radius:5px!important}';

  function clearBadge() {
    clearTimeout(badgeTimer);
    badge?.remove();
    badge=null;
  }
  function reset(){
    clearBadge();
    current?.removeAttribute('data-reytv-focus');
    if(temporaryTab){
      temporaryTab.removeAttribute('tabindex');
      temporaryTab=null;
    }
    current=null;
    selectedUrl="";
    outline.remove();
  }
  function typing(el){
    return el instanceof Element &&
      (el.isContentEditable || !!el.closest('input,textarea,select,form,[contenteditable],[role=textbox],[role=slider],iframe,video'));
  }
  function blockingDialog(){
    return document.querySelector('dialog[open],[aria-modal=true]:not([aria-hidden=true]),[role=dialog]:not([hidden]):not([aria-hidden=true])');
  }
  // Adaptación de cortesía para cambios en el DOM de Netflix. Otros servicios
  // mantienen únicamente sus selectores específicos y la activación F6.
  function entries(){
    const modal=blockingDialog();
    const profileGate=!!document.querySelector('.profiles-gate-container,.profile-gate,[data-uia="profile-gate"]');
    if(modal && !(catalog.profiles && profileGate))return [];
    const selectors=catalog.autoStart
      ? catalog.links+',a[href],button:not([disabled]),[role="button"],[role="link"],[tabindex="0"],[data-uia*="title-card"],[data-testid*="title-card"],[class*="title-card"],[class*="titleCard"]'
      : catalog.links;
    const results=[],seen=new Set();
    // Los catálogos grandes pueden contener cientos de títulos fuera de pantalla.
    // El límite evita ralentizar el Chromebox cuando se mantiene pulsada una flecha.
    const nodes=document.querySelectorAll(selectors);
    for(let i=0;i<Math.min(nodes.length,850);i++){
      const node=nodes[i];
      const el=node.matches('a[href],button,[role="button"],[role="link"],[tabindex]')
        ? node : node.closest('a[href],button,[role="button"],[role="link"],[tabindex]')||node;
      // Los contenedores de tarjetas con enlaces internos no son destinos
      // independientes: seleccionar su wrapper daría foco a un bloque completo.
      if(!el.matches('a[href],button,[role="button"],[role="link"],[tabindex]')&&
         el.querySelector('a[href],button,[role="button"],[role="link"],[tabindex]'))continue;
      if(seen.has(el)||!el.isConnected||el.closest('[inert],[aria-hidden="true"],form')||
         el.matches('input,textarea,select,[contenteditable],[disabled],[aria-disabled="true"]'))continue;
      if(modal&&!modal.contains(el))continue;
      if(el.matches('a[href]')&&el.origin!==location.origin)continue;
      if(!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
      const r=el.getBoundingClientRect();
      if(r.width<28||r.height<24||r.bottom< -innerHeight||r.top>innerHeight*2||
         r.right<0||r.left>=innerWidth)continue;
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(x<0||x>=innerWidth)continue;
      // Excluir elementos tapados de la pantalla; no penalizar carruseles
      // cuando la tarjeta visible tiene un overlay decorativo encima.
      if(y>=0&&y<innerHeight){
        const above=document.elementFromPoint(x,y);
        if(above&&!el.contains(above)&&!above.contains(el)&&
           !above.closest('[class*="title-card"],[class*="titleCard"],[data-uia*="title-card"]'))continue;
      }
      seen.add(el);
      const isCard=!!(
        el.closest('.title-card,.slider-item,[data-uia*="title-card"],[data-testid*="title-card"],[class*="title-card"],[class*="titleCard"]') ||
        el.matches('a[href*="/watch/"],a[href*="/title/"]') ||
        (r.width>=95&&r.height>=60&&el.querySelector('img,picture,video'))
      );
      const score=(isCard?12:0)
        +(el.closest('main,[role="main"],.lolomo')?3:0)
        -(el.closest('header,nav,[role="navigation"]')?10:0);
      results.push({el,x,y,score});
    }
    return results;
  }
  function firstVisible(items){
    const visible=items.filter(item=>item.y>=0&&item.y<innerHeight&&item.x>=0&&item.x<innerWidth);
    if(!visible.length)return null;
    if(!catalog.autoStart)return visible[0];
    return visible.reduce((best,item)=>{
      if(!best||item.score>best.score)return item;
      if(item.score===best.score&&item.y<best.y)return item;
      return best;
    },null);
  }
  function select(el){
    if(!el)return false;
    // Evita que el evento focusin de Chrome interprete el cambio propio
    // del navegador de ReyTV como una selección ajena.
    const previous=current;
    current=null;
    previous?.removeAttribute('data-reytv-focus');
    if(temporaryTab){temporaryTab.removeAttribute('tabindex');temporaryTab=null;}
    if(el.tabIndex<0 && !el.hasAttribute('tabindex')){
      el.setAttribute('tabindex','0');
      temporaryTab=el;
    }
    el.focus({preventScroll:true});
    if(document.activeElement!==el){
      reset();
      return false;
    }
    current=el;
    current.setAttribute('data-reytv-focus','');
    current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    selectedUrl=location.href;
    if(!outline.isConnected)document.head?.append(outline);
    return true;
  }
  function showHint(message='ReyTV · Flechas para navegar · Enter para elegir · Esc para salir'){
    clearBadge();
    badge=document.createElement('div');
    badge.textContent=message;
    badge.style.cssText='position:fixed;bottom:5%;left:50%;transform:translateX(-50%);padding:12px 22px;border-radius:20px;background:#092129;color:#fff;font:600 17px sans-serif;pointer-events:none;z-index:2147483647';
    document.body.append(badge);
    badgeTimer=setTimeout(()=>{badge?.remove();badge=null;},2400);
  }
  function nearest(from,list,key){
    const vector={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[key];
    if(!vector)return null;
    let best=null,cost=Infinity;
    for(const item of list){
      if(item.el===from.el)continue;
      const dx=item.x-from.x,dy=item.y-from.y;
      const along=dx*vector[0]+dy*vector[1],cross=Math.abs(dx*vector[1]-dy*vector[0]);
      if(along<=10 || cross>Math.max(along*1.65,50))continue;
      const score=along+cross*2.1;
      if(score<cost){best=item.el;cost=score;}
    }
    return best;
  }
  function scrollRow(key){
    if(key!=='ArrowLeft'&&key!=='ArrowRight')return false;
    const node=current;
    if(!node)return false;
    for(let el=node.parentElement;el&&el!==document.body;el=el.parentElement){
      if(el.scrollWidth>el.clientWidth+40 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)){
        const before=el.scrollLeft;
        el.scrollBy({left:(key==='ArrowRight'?1:-1)*Math.max(el.clientWidth*.65,250),behavior:'instant'});
        return el.scrollLeft!==before;
      }
    }
    // Los carruseles de Netflix pueden usar transformaciones en vez de scroll nativo.
    const row=node.closest('.slider,.lolomoRow,[data-uia="slider"],.title-card-container');
    const next=row?.querySelector(key==='ArrowRight'
      ? 'button[aria-label*="Next"],button[aria-label*="Siguiente"],.handleNext'
      : 'button[aria-label*="Previous"],button[aria-label*="Anterior"],.handlePrev');
    if(next&&next.getClientRects().length){next.click();return true;}
    return false;
  }
  addEventListener('pointerdown',reset,true);
  addEventListener('pagehide',reset);
  addEventListener('popstate',reset);
  addEventListener('focusin',e=>{
    if(current && e.target!==current)reset();
  });
  addEventListener('keydown',e=>{
    if(current&&(selectedUrl!==location.href || !current.isConnected))reset();
    if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey ||
       !catalog.route.test(location.pathname)||document.fullscreenElement||typing(e.target)){
      if(current&&(typing(e.target)||document.fullscreenElement))reset();
      return;
    }
    if(e.key==='Escape'&&current){reset();e.preventDefault();return;}
    if(e.key==='F6'){
      if(current){reset();e.preventDefault();return;}
      const list=entries();
      const first=firstVisible(list);
      if(first&&select(first.el)){
        showHint('ReyTV Experience activa · '+list.length+' controles detectados');
      }else{
        showHint('ReyTV Experience activa · No se detectaron tarjetas en esta pantalla');
      }
      e.preventDefault();
      return;
    }
    if(!current&&!catalog.autoStart)return;
    if(current&&e.key==='Enter'&&!e.repeat){
      const target=current;
      e.preventDefault();e.stopPropagation();
      reset();
      target.click();
      return;
    }
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    const list=entries();
    if(list.length<2){if(current)reset();return;}
    let from=list.find(item=>item.el===current);
    if(!from){
      if(!catalog.autoStart)return;
      const first=firstVisible(list);
      if(!first||!select(first.el))return;
      from=first;
      showHint();
    }
    const target=nearest(from,list,e.key);
    if(target){
      if(select(target)){e.preventDefault();e.stopPropagation();}
    }else if(scrollRow(e.key)){
      e.preventDefault();e.stopPropagation();
    }else if(current===from.el){
      // Al iniciar navegación automática, impedir que la misma pulsación
      // desplace la página fuera de la selección.
      e.preventDefault();
    }
  },true);
})();
