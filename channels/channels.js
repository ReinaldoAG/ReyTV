(() => {
  'use strict';
  const names = {stable:'Estable',beta:'Beta'};
  const query = new URLSearchParams(location.search);
  const get = async url => {
    const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw Error('Servicio local no disponible. Pulsa F8.');
    return response.json();
  };
  async function post(body){
    const {token}=await get('/api/status');
    const response=await fetch('/api/channels',{method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/json','X-ReyTV-Token':token},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'No se completó la operación.');
    return data;
  }
  // Antes de confirmar, comprobar el DOM visible y la navegación del menú real.
  window.addEventListener('reytv-rendered',()=>{
    const first=document.querySelector('.app-card');
    if(!first || !first.getClientRects().length || !query.has('boot'))return;
    const original=document.activeElement;
    first.focus();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    if(!document.activeElement.matches('.app-card') || document.activeElement===first)return;
    (original.matches('.app-card')?original:first).focus();
    requestAnimationFrame(()=>requestAnimationFrame(async ()=>{
      for(let attempt=0;attempt<3;attempt++){
        try{await post({ready:query.get('boot')});return;}
        catch{await new Promise(resolve=>setTimeout(resolve,500));}
      }
    }));
  },{once:true});

  const style=document.createElement('style');
  style.textContent=`
    .channel-view{font-size:clamp(15px,1.28vw,25px);color:#f5f9ff}
    .channel-view h2{font-size:1.55em;letter-spacing:-.035em;margin:0 0 .65em}
    .channel-view header,.channel-tabs,.channel-actions{display:flex;align-items:center;gap:.65em}
    .channel-view header{justify-content:space-between}
    .channel-view header small{color:#adc5db}
    .channel-view button{font:inherit;border:1px solid #ffffff26;border-radius:.9em;padding:.8em 1.15em;background:#1c304d;color:#effaff;font-weight:650}
    .channel-tabs button{flex:1;text-align:left;padding:1em;background:linear-gradient(130deg,#194752,#13283c)}
    .channel-tabs button:last-child{background:linear-gradient(130deg,#4a3874,#222445)}
    .channel-tabs button[aria-pressed=true]{border-color:#74f2d6;box-shadow:inset 0 0 0 2px #74f2d6}
    .channel-tabs strong{font-size:1.35em}
    .channel-tabs span{display:block;color:#d0e1f0;margin-top:.45em;font-weight:500}
    .channel-tabs small{float:right;color:#8dffdd}
    .channel-view button:is(:focus,:hover){outline:3px solid white;outline-offset:3px}
    .channel-view .channel-main{background:#83efd7;color:#0a2430}
    .channel-view .channel-actions{flex-wrap:wrap}
    .channel-view p{margin:.7em 0;line-height:1.35;color:#cddbeb}
    .channel-view .channel-status{color:#99f0df;min-height:1.4em}
    .channel-view ol{list-style:none;padding:0;font-size:.92em;line-height:1.65;color:#b6c6dc}
    .channel-view progress{width:100%;accent-color:#82e4cf}
    .channel-view [hidden]{display:none!important}
    .channel-view dialog{width:min(560px,76vw);padding:2em;border:1px solid #779ab3;background:#14243e;border-radius:1.5em;color:white}
    .channel-view dialog::backdrop{background:#040917be}
  `;
  document.head.append(style);
  window.ReyChannels=panel=>{
    const box=panel.querySelector('[data-settings-pane=updates]');
    box.classList.add('channel-view');
    box.innerHTML=`
      <header><h2>Canal de actualizaciones</h2><small id="channel-space"></small></header>
      <div class="channel-tabs"></div><p id="channel-note"></p>
      <div class="channel-actions">
        <button id="channel-main" class="channel-main"></button>
        <button id="channel-check">Buscar versión</button>
        <button id="channel-return">Volver a ReyTV Estable</button>
        <button id="channel-undo">Versión anterior</button>
      </div>
      <p role="status" class="channel-status">Leyendo versiones…</p>
      <progress hidden aria-label="Instalación en curso"></progress>
      <ol></ol>
      <dialog><h2>¿Continuar?</h2><p></p><div class="channel-actions"><button>Cancelar</button>
        <button class="channel-main">Confirmar</button></div></dialog>`;
    const el=selector=>box.querySelector(selector);
    const main=el('#channel-main'),check=el('#channel-check'),back=el('#channel-return'),
          undo=el('#channel-undo'),status=el('.channel-status'),dialog=el('dialog');
    let selected,info,busy=false;
    const controls=[main,check,back,undo];
    for(const [key,name] of Object.entries(names)){
      const tab=document.createElement('button');
      tab.dataset.channel=key;
      tab.innerHTML='<small></small><strong>'+name+'</strong><span></span>';
      tab.onclick=()=>{selected=key;paint();};
      controls.push(tab);el('.channel-tabs').append(tab);
    }
    function paint(){
      if(!info)return;
      const row=info.channels[selected],available=row.available;
      for(const tab of el('.channel-tabs').children){
        const key=tab.dataset.channel;
        tab.setAttribute('aria-pressed',String(key===selected));
        tab.querySelector('small').textContent=key===info.running?'En uso · '+info.version:'';
        tab.querySelector('span').textContent=info.channels[key].version?'Instalada · '+info.channels[key].version:'Sin instalar';
      }
      el('#channel-space').textContent=(info.space/1024).toFixed(1)+' GB libres';
      el('#channel-note').textContent=selected==='beta'?'Experimental · Perfil separado. Inicia sesión de nuevo en tus aplicaciones.':'Recomendada para uso diario · Conserva tus cuentas y favoritos.';
      const fresh=available && row.sha!==available.sha;
      main.hidden=false;
      if(fresh){
        main.textContent=(row.version?'Actualizar a ':'Instalar ')+available.version;
        main.onclick=()=>confirmAction('install');
      }else if(row.version&&(info.running!==selected||info.version!==row.version||info.runningSha!==row.sha)){
        main.textContent='Activar '+names[selected];main.onclick=()=>confirmAction('activate');
      }else main.hidden=true;
      check.textContent=row.version?'Buscar actualización':'Consultar '+names[selected];
      back.hidden=info.running==='stable';
      if(selected==='stable'&&!back.hidden&&row.goodSha===row.sha&&!fresh)main.hidden=true;
      undo.hidden=!row.rollback;
      status.textContent=available?(fresh?'Disponible · '+available.version:'Tienes la última versión.'):
        (selected==='beta'&&info.space<580&&!row.version?'Revisa el espacio antes de instalar Beta.':'');
      el('ol').replaceChildren(...info.log.slice(0,3).map(line=>{
        const li=document.createElement('li');li.textContent=line;return li;
      }));
    }
    function confirmAction(action){
      const label=action==='return'?'Estable':names[selected];
      el('dialog p').textContent=action==='install'?'Descargar y verificar '+label+'. La sesión actual seguirá abierta.':
        'Se cerrará Chrome y se abrirá '+label+(action==='rollback'?' en su versión anterior.':'.');
      dialog.showModal();el('dialog button').focus();
      el('dialog button').onclick=()=>dialog.close();
      el('dialog button:last-child').onclick=()=>{dialog.close();run(action);};
    }
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key.startsWith('Arrow')){
        e.preventDefault();el(e.key==='ArrowRight'?'dialog button:last-child':'dialog button').focus();
      }
      if(e.key==='Backspace'||e.key==='BrowserBack')dialog.close();
    };
    async function refresh(){
      info=await get('/api/channels');
      selected ||= info.running;
      paint();
    }
    async function run(action){
      if(busy)return;
      busy=true;
      const previous=document.activeElement;
      controls.forEach(b=>b.disabled=true);
      el('progress').hidden=false;
      status.textContent=action==='check'?'Buscando…':'Preparando…';
      const timer=setInterval(async()=>{
        try{const data=await get('/api/channels');if(busy&&data.progress)status.textContent=data.progress;}catch{}
      },600);
      try{
        const result=await post({action,channel:selected});
        if(result.switch){status.textContent=result.message;return;}
        await refresh();
        if(action!=='check')status.textContent=result.message;
      }catch(error){status.textContent=error.message;}
      finally{
        clearInterval(timer);busy=false;el('progress').hidden=true;
        controls.forEach(b=>b.disabled=false);
        if(box.isConnected&&!box.hidden&&box.contains(previous))(main.hidden?check:main).focus();
      }
    }
    check.onclick=()=>run('check');
    back.onclick=()=>confirmAction('return');
    undo.onclick=()=>confirmAction('rollback');
    controls.forEach(b=>b.disabled=true);
    refresh().then(()=>controls.forEach(b=>b.disabled=false)).catch(e=>status.textContent=e.message);
  };
})();
