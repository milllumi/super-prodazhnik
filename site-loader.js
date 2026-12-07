/* Phase-aware first screen: no waiting after data is ready, no overlays during refresh. */
(function(root){
  'use strict';
  const presets=new Set(['classic','pixel','style','comic']);
  const noMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const systemDark=matchMedia('(prefers-color-scheme: dark)');
  const markup=`
   <div class="sl-notification sl-sr" role="status" aria-live="polite"></div>
   <div class="sl-screen" hidden aria-hidden="true">
    <div class="sl-ambient" aria-hidden="true"></div>
    <div class="sl-content">
     <div class="sl-wordmark" aria-hidden="true"><i></i><b>SUPER PROдажник</b></div>
     <div class="sl-illustration" aria-hidden="true">
      <div class="sl-art sl-classic"><div class="sl-glass"></div><i class="sl-classic-orbit"></i><div class="sl-classic-ring"><i></i></div><div class="sl-classic-mark"><svg viewBox="0 0 64 64" fill="none"><path d="M25 14h-5a6 6 0 0 0-6 6v5m25-11h5a6 6 0 0 1 6 6v5M14 39v5a6 6 0 0 0 6 6h5m14 0h5a6 6 0 0 0 6-6v-5" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="m32 22 10 10-10 10-10-10z" fill="currentColor"/></svg></div></div>
      <div class="sl-art sl-pixel"><div class="sl-grid"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="sl-pixel-track"><b></b><b></b><b></b><b></b></div></div>
      <div class="sl-art sl-style"><div class="sl-style-field"><i></i><i></i><i></i></div><div class="sl-style-label">S<span>.</span></div><div class="sl-style-orbit"></div><div class="sl-style-coordinate">01 / SYNC</div></div>
      <div class="sl-art sl-comic"><div class="sl-comic-plate"></div><svg class="sl-bolt" viewBox="0 0 160 160"><path d="M81 13 96 53 131 29 122 67 153 77 124 98 136 135 99 118 77 151 64 115 24 134 39 96 9 75 47 64 42 27 68 45Z" fill="var(--sl-yellow)" stroke="var(--sl-edge)" stroke-width="4.5" stroke-linejoin="round"/><path d="M85 43 66 83h15l-9 33 36-49H91l11-24z" fill="var(--sl-plan)" stroke="var(--sl-edge)" stroke-width="3.5" stroke-linejoin="round"/></svg><i class="sl-comic-strike one"></i><i class="sl-comic-strike two"></i></div>
     </div>
     <div class="sl-title">Загружаем данные<span aria-hidden="true">…</span></div>
     <p class="sl-caption" aria-hidden="true">Подготавливаем рабочий экран</p>
    </div>
   </div>`;
  let host,screen,live,active=null;
  function mount(){
    if(host)return screen;
    host=document.createElement('div');host.id='siteBoot';host.innerHTML=markup;
    document.body.append(host); screen=host.querySelector('.sl-screen');live=host.querySelector('.sl-notification');
    return screen;
  }
  function appearance({pre,scheme}={}){
    mount();
    host.dataset.slPreset=presets.has(pre)?pre:'classic';
    host.dataset.slColor=scheme==='dark'||(scheme!=='light'&&systemDark.matches)?'dark':'light';
    host.dataset.slMotion=noMotion.matches?'reduce':'normal';
  }
  function preferences(get){
    let p={};
    try{p=JSON.parse(get('theme:'+(get('login')||'guest'))||'{}')||{};}catch(_){}
    let pre=p.pre==='renewed'?'classic':p.pre;
    if(!presets.has(pre)){
      let old=p.ios;
      try{old=old||get('ios16');}catch(_){}
      pre=old==='px'?'pixel':old==='bk'?'style':old==='cm'?'comic':'classic';
    }
    const scheme=['light','dark'].includes(p.scheme)?p.scheme:'system';
    return {pre,scheme};
  }
  function finish(){
    if(!active)return;
    const {app,inert,busy,timer,frame}=active;
    active=null;clearTimeout(timer);cancelAnimationFrame(frame);
    screen.hidden=true;live.textContent='';
    if(app){
      if(!inert)app.removeAttribute('inert');
      if(busy===null)app.removeAttribute('aria-busy');else app.setAttribute('aria-busy',busy);
    }
  }
  function begin(app,get){
    finish();
    appearance(preferences(typeof get==='function'?get:()=>null));
    if(getComputedStyle(screen).position!=='fixed')return; // preserve the inline fallback if the stylesheet failed
    active={app,inert:app?.hasAttribute('inert'),busy:app?.getAttribute('aria-busy'),timer:0,frame:0};
    app?.setAttribute('inert','');app?.setAttribute('aria-busy','true');
    screen.hidden=false;
    const current=active;
    current.frame=requestAnimationFrame(()=>{if(active===current)live.textContent='Загружаем данные';});
    // A very slow or stalled network returns control to the existing inline loader/retry.
    current.timer=setTimeout(()=>{if(active===current)finish();},12000);
  }
  function preview(pre,scheme){
    appearance({pre,scheme});screen.hidden=false;
    screen.getAnimations({subtree:true}).forEach(a=>{a.currentTime=0;a.play();});
  }
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')finish();});
  root.SiteBootLoader={begin,finish,preview,preferences};
})(globalThis);
