// ReyTV Experience: navegación espacial local de catálogos, sin cookies ni APIs de cuentas.
// No manipula el reproductor, la autenticación, el DRM ni el contenido de los formularios.
(() => {
  // Señal fija del lanzador X11. Ignorar eventos sintéticos de la web.
  addEventListener('keydown',e=>{
    if (!e.isTrusted || e.key!=='F4' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) location.replace('http://127.0.0.1:18763/index.html?tv=1&home=1');
  },true);
  let current=null, selectedUrl="", badge=null, badgeTimer=null, temporaryTab=null;
  let stats={};
  const outline=document.createElement('style');
  outline.textContent='[data-reytv-focus]{outline:5px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 9px #06182199!important;border-radius:5px!important}';

  function clearBadge() {
    clearTimeout(badgeTimer);
    badge?.remove();
    badge=null;
  }
  function reset(){
    tv?.clear();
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
  function visible(el){
    if(typeof el.checkVisibility==='function' && !el.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false;
    const r=el.getBoundingClientRect(), style=getComputedStyle(el);
    return r.width>0&&r.height>0&&style.visibility!=='hidden'&&style.display!=='none'&&style.opacity!=='0';
  }
  function blockingDialog(){
    return [...document.querySelectorAll('dialog[open],[aria-modal="true"],[role="dialog"]')].find(el=>{
      if(el.closest('[hidden],[aria-hidden="true"],[inert]')||!visible(el))return false;
      const r=el.getBoundingClientRect();
      if(r.width<40||r.height<40||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return false;
      const hit=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,r.left+r.width/2)),Math.max(0,Math.min(innerHeight-1,r.top+r.height/2)));
      return hit && el.contains(hit);
    })||null;
  }
  // Adaptación de cortesía para cambios en el DOM de Netflix. Otros servicios
  // mantienen únicamente sus selectores específicos y la activación F6.
  function entries(region){
    const modal=blockingDialog();
    const profileGate=!!document.querySelector('.profiles-gate-container,.profile-gate,[data-uia="profile-gate"]') || /profile/i.test(location.pathname);
    stats={total:0,hidden:0,excluded:0,geometry:0,covered:0,usable:0,onScreen:0,modal:!!modal};
    if(modal && !catalog.autoStart && !(catalog.profiles && profileGate))return [];
    const selectors=catalog.autoStart
      ? catalog.links+',a[href],button:not([disabled]),[role="button"],[role="link"],[tabindex="0"],[data-uia*="title-card"],[data-testid*="title-card"],[class*="title-card"],[class*="titleCard"]'
      : catalog.links;
    const results=[],seen=new Set();
    // Los catálogos grandes pueden contener cientos de títulos fuera de pantalla.
    // El límite evita ralentizar el Chromebox cuando se mantiene pulsada una flecha.
    const scope=modal||region||document;
    const nodes=[...scope.querySelectorAll(selectors)];
    // Interfaces modernas: imágenes dentro de tarjetas con handlers en divs.
    if(catalog.autoStart){
      for(const image of [...scope.querySelectorAll('img,picture,[role="img"]')].slice(0,650)){
        let candidate=image.closest('a[href],button,[role="button"],[role="link"],[tabindex],[data-uia*="profile"],[data-uia*="card"],[data-testid*="card"],[class*="profile-avatar"]');
        if(!candidate){
          for(let p=image.parentElement,depth=0;p&&depth<5;p=p.parentElement,depth++){
            const r=p.getBoundingClientRect();
            if(r.width>innerWidth*.8||r.height>innerHeight*.65)break;
            if(getComputedStyle(p).cursor==='pointer'||p.hasAttribute('onclick')){candidate=p;break;}
          }
        }
        if(candidate&&candidate!==image)nodes.push(candidate);
      }
    }
    stats.total=nodes.length;
    for(let i=0;i<Math.min(nodes.length,1500);i++){
      const node=nodes[i];
      const el=node.matches('a[href],button,[role="button"],[role="link"],[tabindex]')
        ? node : node.closest('a[href],button,[role="button"],[role="link"],[tabindex]')||node;
      // Los contenedores de tarjetas con enlaces internos no son destinos
      // independientes: seleccionar su wrapper daría foco a un bloque completo.
      if(!el.matches('a[href],button,[role="button"],[role="link"],[tabindex]')&&
         el.querySelector('a[href],button,[role="button"],[role="link"],[tabindex]'))continue;
      if(seen.has(el))continue;
      seen.add(el);
      if(!el.isConnected||el.closest('[inert],[aria-hidden="true"],form')||
         el.matches('input,textarea,select,[contenteditable],[disabled],[aria-disabled="true"]')||
         (modal&&!modal.contains(el))||(el.matches('a[href]')&&el.origin!==location.origin)){stats.excluded++;continue;}
      if(!visible(el)){stats.hidden++;continue;}
      const r=el.getBoundingClientRect();
      if(r.width<28||r.height<24||r.bottom< -innerHeight||r.top>innerHeight*2||
         r.right<=0||r.left>=innerWidth){stats.geometry++;continue;}
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(x<0||x>=innerWidth){stats.geometry++;continue;}
      // Excluir elementos tapados de la pantalla; no penalizar carruseles
      // cuando la tarjeta visible tiene un overlay decorativo encima.
      if(y>=0&&y<innerHeight){
        const above=document.elementFromPoint(x,y);
        if(above&&!el.contains(above)&&!above.contains(el)&&
           !above.closest('[class*="title-card"],[class*="titleCard"],[data-uia*="title-card"]')){stats.covered++;continue;}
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
    stats.usable=results.length;
    stats.onScreen=results.filter(item=>item.y>=0&&item.y<innerHeight).length;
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
    if(typeof el.focus==='function')el.focus({preventScroll:true});
    // En Netflix algunas tarjetas son contenedores de React sin foco nativo.
    if(document.activeElement!==el&&!catalog.autoStart){
      reset();
      return false;
    }
    current=el;
    current.setAttribute('data-reytv-focus','');
    selectedUrl=location.href;
    if(tv){tv.paint(el);return true;}
    current.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    if(!outline.isConnected)document.head?.append(outline);
    return true;
  }
  function showHint(message='ReyTV · Flechas para navegar · Enter para elegir · Esc para salir'){
    clearBadge();
    badge=document.createElement('div');
    badge.textContent=message;
    badge.style.cssText='position:fixed;bottom:5%;left:50%;transform:translateX(-50%);padding:12px 22px;max-width:85vw;width:max-content;white-space:normal;text-align:center;border-radius:20px;background:#092129;color:#fff;font:600 17px sans-serif;pointer-events:none;z-index:2147483647';
    document.body.append(badge);
    badgeTimer=setTimeout(()=>{badge?.remove();badge=null;},catalog.autoStart?6000:2400);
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
  const tv=catalog.television?.({visible,blockingDialog,entries,nearest,firstVisible,
    select,reset,showHint,typing,current:()=>current,stats:()=>stats});
  addEventListener('pointerdown',reset,true);
  addEventListener('pagehide',reset);
  addEventListener('popstate',reset);
  addEventListener('focusin',e=>{
    if(current && e.target!==current && (!tv?.busy()||typing(e.target)))reset();
  });
  addEventListener('keydown',e=>{
    if(tv?.busy() && tv.pending(e))return;
    if(current&&(selectedUrl!==location.href || !current.isConnected))reset();
    if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey ||
       !catalog.route.test(location.pathname)||document.fullscreenElement||typing(e.target)||tv?.player(e.target)){
      if(current&&(typing(e.target)||document.fullscreenElement))reset();
      return;
    }
    if(tv && tv.key(e))return;
    if(e.key==='Escape'&&current){reset();e.preventDefault();return;}
    if(e.key==='F6'){
      if(current){
        reset();
        if(!catalog.autoStart){e.preventDefault();return;}
      }
      const list=entries();
      const first=firstVisible(list);
      if(first&&select(first.el)){
        showHint('ReyTV Experience activa · '+list.length+' controles detectados');
      }else{
        showHint('ReyTV Experience activa · No se detectaron tarjetas seleccionables · DOM '+(stats.total||0)+' · válidos '+(stats.usable||0)+' · visibles '+(stats.onScreen||0)+' · ocultos '+(stats.hidden||0)+' · excluidos '+(stats.excluded||0)+' · geometría '+(stats.geometry||0)+' · tapados '+(stats.covered||0)+' · diálogo '+(stats.modal?'sí':'no'));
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
    if(!list.length){if(current)reset();return;}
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
