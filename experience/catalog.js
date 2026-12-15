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
  function entries(){
    const modal=blockingDialog();
    // En el selector de perfiles de Netflix, la pantalla puede ser un diálogo.
    // En otras ventanas modales, no secuestrar el teclado.
    const profileGate=!!document.querySelector('.profiles-gate-container,.profile-gate,[data-uia="profile-gate"]');
    if(modal && !(catalog.profiles && profileGate))return [];
    const results=[],seen=new Set();
    for(const item of document.querySelectorAll(catalog.links)){
      const el=item.matches('a[href],button,[role="button"],[tabindex]')?item:
               item.closest('a[href],button,[role="button"],[tabindex]')||item;
      if(seen.has(el)||!el.isConnected||el.closest('[inert],[aria-hidden="true"],form'))continue;
      if(modal&&!modal.contains(el))continue;
      if(el.matches('a[href]')&&el.origin!==location.origin)continue;
      if(el.matches('input,textarea,select,[contenteditable]'))continue;
      if(!el.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
      const r=el.getBoundingClientRect();
      if(r.width<24||r.height<20||r.bottom< -innerHeight||r.top>innerHeight*2||
         r.right< -innerWidth||r.left>innerWidth*2)continue;
      const x=r.left+r.width/2, y=r.top+r.height/2;
      if(x>=0&&x<innerWidth&&y>=0&&y<innerHeight){
        const above=document.elementFromPoint(x,y);
        if(above&&!el.contains(above)&&!above.contains(el))continue;
      }
      seen.add(el);
      results.push({el,x,y});
    }
    return results;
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
  function showHint(){
    clearBadge();
    badge=document.createElement('div');
    badge.textContent='ReyTV · Flechas para navegar · Enter para elegir · Esc para salir';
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
      const first=entries().find(item=>item.y>=0&&item.y<innerHeight&&item.x>=0&&item.x<innerWidth);
      if(first&&select(first.el)){showHint();e.preventDefault();}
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
      const first=list.find(item=>item.y>=0&&item.y<innerHeight&&item.x>=0&&item.x<innerWidth);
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
