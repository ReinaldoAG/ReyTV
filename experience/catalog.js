// Solo el documento superior, sin mensajes al backend ni acceso a cookies.
(() => {
  let current, url, badge, timer;
  const style = document.createElement('style');
  style.textContent = '[data-reytv-focus]:focus{outline:5px solid #82ffdf!important;outline-offset:-5px!important}';
  function reset() {
    clearTimeout(timer);
    current?.removeAttribute('data-reytv-focus');
    current = null;
    badge?.remove();
    style.remove();
  }
  function select(link) {
    current?.removeAttribute('data-reytv-focus');
    current = null;
    link.focus({preventScroll:true});
    if (document.activeElement !== link) { reset(); return false; }
    current = link;
    link.setAttribute('data-reytv-focus', '');
    link.scrollIntoView({block:'nearest', inline:'nearest'});
    return true;
  }
  function entries() {
    return [...document.querySelectorAll(catalog.links)].flatMap(link => {
      if (link.origin !== location.origin || link.closest('[inert],[aria-hidden=true],form') ||
          !link.checkVisibility({visibilityProperty:true,opacityProperty:true})) return [];
      const r = link.getBoundingClientRect();
      if (r.width < 36 || r.height < 24 || r.bottom < -innerHeight || r.top > 2*innerHeight) return [];
      const x = r.left+r.width/2, y = r.top+r.height/2;
      if (x < 0 || x >= innerWidth) return [];
      if (y >= 0 && y < innerHeight && !link.contains(document.elementFromPoint(x,y))) return [];
      return [{link,x,y}];
    });
  }
  addEventListener('pointerdown', reset, true);
  addEventListener('pagehide', reset);
  addEventListener('popstate', reset);
  addEventListener('focusin', e => { if (current && current !== e.target) reset(); });
  addEventListener('keydown', e => {
    if (current && (url !== location.href || e.target !== current)) reset();
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.key !== 'F6' && !current) return;
    if (!catalog.route.test(location.pathname) || document.fullscreenElement ||
        e.target.isContentEditable || e.target.closest('input,textarea,select,form,iframe,video,[role=textbox],[role=slider]') ||
        document.querySelector('dialog[open],[aria-modal=true]:not([aria-hidden=true]),[role=dialog]:not([hidden]):not([aria-hidden=true])')) {
      reset(); return;
    }
    if (e.key === 'F6' || e.key === 'Escape') {
      if (current) { reset(); e.preventDefault(); return; }
      const first = entries().find(item => item.y >= 0 && item.y < innerHeight);
      if (!first || !select(first.link)) return;
      url = location.href;
      document.head.append(style);
      badge = document.createElement('div');
      badge.textContent = 'ReyTV   ·   Flechas para elegir   ·   Esc para salir';
      badge.style.cssText = 'position:fixed;bottom:6%;left:50%;transform:translateX(-50%);padding:14px 24px;border-radius:24px;background:#092129;color:#afffea;font:600 18px sans-serif;pointer-events:none;z-index:2147483647';
      document.body.append(badge);
      timer = setTimeout(()=>badge.remove(),2400);
      e.preventDefault();
      return;
    }
    const vector = {ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0]}[e.key];
    if (!vector) return;
    const items = entries(), from = items.find(item=>item.link === current);
    if (!from) { reset(); return; }
    let best, cost = Infinity;
    for (const item of items) {
      const dx=item.x-from.x, dy=item.y-from.y;
      const along=dx*vector[0]+dy*vector[1], cross=Math.abs(dx*vector[1]-dy*vector[0]);
      if (along > 10 && cross < along && along+2*cross < cost) {
        best=item.link;
        cost=along+2*cross;
      }
    }
    if (best && select(best)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
})();
