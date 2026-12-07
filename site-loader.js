/* sl-motion-v4 */
/* Backdrop for existing loading art. No timer, data, input handlers or lifecycle. */
(() => {
  const tiles=[
    [7,20,7,'circle',0],[15,11,4,'soft',1],[32,19,6,'soft',2],[53,12,4,'circle',3],
    [72,16,6,'soft',1],[84,11,4,'circle',2],[92,28,6,'soft',0],[96,53,4,'circle',1],
    [90,73,6,'soft',3],[82,86,5,'circle',1],[66,79,6,'soft',2],[48,88,4,'soft',1],
    [32,83,5,'circle',2],[18,87,6,'soft',3],[9,73,5,'circle',2],[4,50,5,'soft',3]
  ];
  const pieces=(namespace,n)=>Array.from({length:n},(_,i)=>`<i class="${namespace} ${namespace}-${i+1}" style="--i:${i}"></i>`).join('');
  const pixels=tiles.map(([x,y,d,shape,lane],i)=>`<i class="sl4-pixel-tile ${shape}" style="--x:${x}%;--y:${y}%;--d:${d};--i:${i};--lane:${lane}"></i>`).join('');
  const rails=pieces('sl4-register',4), corners=pieces('sl4-corner',4);
  const markup=`<div class="sl4-stage" aria-hidden="true">
   <div class="sl4-scene sl4-classic">
    <i class="sl4-aurora"></i><i class="sl4-arc sl4-arc-a"></i><i class="sl4-arc sl4-arc-b"></i>
    <i class="sl4-reflection"></i>${pieces('sl4-pearl',6)}${rails}
   </div>
   <div class="sl4-scene sl4-pixel">
    <i class="sl4-grid"></i>${pixels}<i class="sl4-material-ring"></i><i class="sl4-material-ring sl4-material-ring-b"></i>
    <div class="sl4-cellbar">${pieces('sl4-cell',12)}</div>${corners}
   </div>
   <div class="sl4-scene sl4-style">
    <i class="sl4-slant"></i><i class="sl4-band"></i><i class="sl4-scan"></i>
    <div class="sl4-telemetry">${pieces('sl4-telemetry-tick',9)}</div><div class="sl4-digits">${pieces('sl4-feedback',6)}</div>
    ${corners}
   </div>
   <div class="sl4-scene sl4-comic">
    <i class="sl4-paper"></i><i class="sl4-comic-panel"></i><i class="sl4-speed"></i>
    <i class="sl4-comic-star sl4-comic-star-a"></i><i class="sl4-comic-star sl4-comic-star-b"></i>
    <i class="sl4-comic-frame"></i>${pieces('sl4-comic-accent',4)}${rails}
   </div>
   <i class="sl4-report-motif"></i>
  </div>`;
  globalThis.SiteLoadingDecor={markup};
})();

/* Phase-aware first screen: no waiting after data is ready, no overlays during refresh. */
(function(root){
  'use strict';
  const presets=new Set(['classic','pixel','style','comic']);
  const systemDark=matchMedia('(prefers-color-scheme: dark)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const icons={trend:'M3 19V5m0 14h18M6 15l4-4 4 2 6-7m-5 0h5v5',cards:'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v5H4zM14 15h6v5h-6z',chart:'M4 20h16M6 16v-4m6 4V8m6 8V4',doc:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',eye:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zm10-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',people:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 8v-2a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v2m1-14a3 3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v2',clock:'M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16zm0 3v5l3 2',point:'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zm0-13a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',prize:'M7 4h10v6a5 5 0 0 1-10 0zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4m-4 3v5m-4 0h8',check:'M5 4h14v16H5zM8 12l3 3 5-6'};
  const jobs={news:['Новости','Загружаем ленту новостей','doc'],calc:['Калькулятор бонуса','Подготавливаем графики','chart'],boot:['SUPER PROдажник','Открываем рабочее пространство',''],analytics:['Аналитика','Готовим показатели и графики','chart'],cards:['Карточки','Собираем показатели по салонам','cards'],forecast:['Прогноз','Готовим план и факт','trend'],reports:['Отчёты','Готовим данные отчёта','doc'],results:['Месяц','Собираем итоги месяца','chart'],dayres:['Итоги дня','Собираем данные за день','clock'],days:['По дням','Готовим динамику по дням','clock'],vmr:['ВМР','Готовим замеры и сводку','eye'],dl:['Сотрудники ДЛ','Собираем показатели сотрудников','people'],tmbonus:['Бонус ТМ','Готовим показатели бонуса','prize'],teambonus:['Бонус команды','Готовим показатели команды','prize'],pivot:['Сводная таблица','Собираем строки отчёта','cards'],tariffs:['Группы тарифов','Готовим данные по тарифам','doc'],recon:['Сопоставления','Готовим карточки для сравнения','doc'],receiptquality:['Журнал расхождений','Готовим список чеков','check'],pulse:['Weekly Pulse','Собираем итоги недели','trend'],diag:['Диагноз','Готовим показатели','check'],summary:['Сводка','Собираем ключевые показатели','chart'],point:['Мой салон','Готовим данные салона','point'],main:['Результаты','Готовим личные показатели','chart'],bonus:['Мой бонус','Готовим показатели бонуса','prize'],attach:['Аттачмент','Собираем показатели по чекам','check'],rating:['Рейтинг','Готовим список участников','prize'],tasks:['Задания','Готовим список заданий','check'],auth:['Входы','Готовим журнал входов','clock'],access:['Доступы','Готовим список доступов','people'],links:['Ссылки','Готовим рабочие ссылки','doc']};
  Object.assign(jobs,{details:['Детали продаж','Готовим детали продаж','chart'],sim:['Детализация СИМ','Готовим детализацию СИМ','doc'],dlbonus:['Бонус сотрудников ДЛ','Собираем показатели бонуса','prize'],vmrmanual:['Ручные замеры ВМР','Загружаем анкеты','eye'],vmraction:['История действий','Загружаем действия','clock'],dayplan:['План на день','Собираем план по салонам','clock']});
  const markup='<div class="sl-notification sl-sr" role="status" aria-live="polite"></div><div class="sl-screen" hidden aria-hidden="true"></div>';
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let host,screen,live,active=null,entry=null;
  function art(key,text){
    const [label,caption,path]=jobs[key];
    return `${globalThis.SiteLoadingDecor.markup}<div class="sl-center"><div class="sl-art" aria-hidden="true"><span class="sl-ornament">${'<i></i>'.repeat(9)}</span><span class="sl-signal"></span><span class="sl-mark"><svg viewBox="0 0 64 64" focusable="false"><use href="#lg"></use></svg></span>${path?`<span class="sl-route"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[path]}"/></svg></span>`:''}</div><strong class="sl-job">${label}</strong><span class="sl-status">${escape(text||caption)}</span><span class="sl-prog" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>`;
  }
  function mount(){
    if(host)return screen;
    host=document.createElement('div');host.id='siteBoot';host.innerHTML=markup;
    document.body.append(host); screen=host.querySelector('.sl-screen');live=host.querySelector('.sl-notification');
    return screen;
  }
  const dark=scheme=>scheme==='dark'||(scheme!=='light'&&systemDark.matches);
  function appearance({pre,scheme}={}){
    mount();
    pre=presets.has(pre)?pre:'classic';
    host.dataset.slPreset=pre;
    host.dataset.slColor=dark(scheme)?'dark':'light';
    host.className=dark(scheme)?'sl-dark':'';
    screen.className='sl-screen sl-surface sl-'+pre;
    screen.innerHTML=art('boot')+'<div class="sl5-cover" hidden aria-hidden="true"><div class="sl5-cover-plate"></div><svg viewBox="0 0 64 64" focusable="false"><use href="#lg"></use></svg><div class="sl5-cover-white"></div></div><div class="sl5-white" hidden aria-hidden="true"></div>';
  }
  function measureCover(){
    const outer=screen.getBoundingClientRect(), mark=screen.querySelector('.sl-mark svg')?.getBoundingClientRect();
    const size=Math.ceil(Math.max(outer.width,outer.height)*1.69);
    screen.style.setProperty('--sl5-size',size+'px');
    if(mark&&size>0){
      screen.style.setProperty('--sl5-dx',(mark.left+mark.width/2-outer.left-outer.width/2)+'px');
      screen.style.setProperty('--sl5-dy',(mark.top+mark.height/2-outer.top-outer.height/2)+'px');
      screen.style.setProperty('--sl5-factor',Math.max(.013,mark.width/size));
    }
  }
  function stage(current,name){
    if(active!==current)return;
    screen.classList.remove('sl5-entering','sl5-exiting','sl5-greeting');
    const cover=screen.querySelector('.sl5-cover'), white=screen.querySelector('.sl5-white');
    cover.hidden=name!=='entering'&&name!=='exiting';
    white.hidden=name!=='greeting';
    if(name!=='loop')screen.classList.add('sl5-'+name);
    current.phase=name;
  }
  function route(from,to,explicit=false){
    entry=(from!==to||explicit)&&jobs[to]&&to!=='boot'?to:null;
  }
  function wait(key,text,explicit=false){
    // Calling this means a report really is waiting on data. Route entry only sizes the loader.
    return pendingMarkup(Object.hasOwn(jobs,key)?key:'reports',text,!(explicit||entry===key));
  }
  function pendingMarkup(key,text,compact=false){
    const root=document.documentElement;
    const pre=reportPreset();
    return `<div class="${dark(root.dataset.theme)?'sl-dark':''}" data-sl-report="${key}"${compact?' data-sl-compact':''}><div class="sl-surface sl-report sl-${pre}" role="status">${art(key,text)}</div></div>`;
  }
  const inFlight=new WeakMap();
  function track(target,key,text){
    if(!target)return ()=>{};
    inFlight.get(target)?.remove();
    const parser=document.createElement('template');
    parser.innerHTML=pendingMarkup(Object.hasOwn(jobs,key)?key:'reports',text,true);
    const panel=parser.content.firstElementChild;
    panel.dataset.slProgress='';
    target.prepend(panel);
    inFlight.set(target,panel);
    // Requests can overlap: settling A may remove its own element, but never B.
    return ()=>{panel.remove();if(inFlight.get(target)===panel)inFlight.delete(target);};
  }
  const reportPreset=()=>({px:'pixel',bk:'style',cm:'comic'})[document.documentElement.dataset.ios]||'classic';
  function syncReports(){
    for(const panel of document.querySelectorAll('[data-sl-report]')){
      panel.classList.toggle('sl-dark',dark(document.documentElement.dataset.theme));
      panel.firstElementChild.className='sl-surface sl-report sl-'+reportPreset();
    }
  }
  systemDark.addEventListener?.('change',syncReports);
  function closeRoute(){entry=null;}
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
  function releaseApp(current){
    const {app,inert,busy}=current;
    if(!app||current.released)return;
    current.released=true;
    if(!inert)app.removeAttribute('inert');
    if(busy===null)app.removeAttribute('aria-busy');else app.setAttribute('aria-busy',busy);
  }
  function finish(){
    if(!active)return;
    const current=active;
    active=null;clearTimeout(current.timer);clearTimeout(current.intro);clearTimeout(current.final);cancelAnimationFrame(current.frame);
    screen.hidden=true;screen.classList.remove('sl-ready','sl5-running','sl5-entering','sl5-exiting','sl5-greeting');
    const white=screen.querySelector('.sl5-white');
    if(white){white.hidden=true;white.replaceChildren();}
    live.textContent='';
    releaseApp(current);
    for(const resolve of current.after)resolve();
  }
  function revealed(){return active?new Promise(resolve=>active.after.push(resolve)):Promise.resolve();}
  function begin(app,get,inline){
    finish();
    appearance(preferences(typeof get==='function'?get:()=>null));
    if(getComputedStyle(screen).position!=='fixed')return; // preserve the inline fallback if the stylesheet failed
    active={app,inert:app?.hasAttribute('inert'),busy:app?.getAttribute('aria-busy'),timer:0,intro:0,final:0,frame:0,start:performance.now(),after:[]};
    app?.setAttribute('inert','');app?.setAttribute('aria-busy','true');
    screen.hidden=false;
    screen.classList.add('sl5-running');
    const current=active;
    if(!reduced.matches){
      measureCover();stage(current,'entering');
      current.intro=setTimeout(()=>stage(current,'loop'),500);
    }else stage(current,'loop');
    current.frame=requestAnimationFrame(()=>{if(active===current)live.textContent='Загружаем данные';});
    // A very slow or stalled network returns control to the existing inline loader/retry.
    current.timer=setTimeout(()=>{
      if(active!==current)return;
      finish(); // Give access to the navigation and retry actions while the original request is still in flight.
      if(inline?.isConnected&&!inline.hidden){
        const note=inline.textContent;
        inline.innerHTML=pendingMarkup('boot');
        const status=inline.querySelector('.sl-status');
        if(note&&status)status.textContent=note;
      }
    },12000);
  }
  function greet(fullName,valid,avatar){
    // Session-bound server response only; callers never use a saved/typed login name.
    const current=active;
    if(!current||current.greeted||typeof fullName!=='string'||!valid?.())return false;
    const words=fullName.trim().split(/\s+/u);
    const name=words[1]||words[0];
    if(!name||!/^[\p{L}\p{M}][\p{L}\p{M}’'\-]{0,47}$/u.test(name))return false;
    current.greeted=true;
    const wordsOfGreeting='Привет, '+name;
    let portrait=null;
    Promise.resolve(avatar).then(img=>{if(active===current&&valid()&&img instanceof HTMLImageElement&&img.naturalWidth)portrait=img;}).catch(()=>{});
    const greeting=document.createElement('span');
    greeting.className='sl5-greeting-copy';
    greeting.append(document.createTextNode(wordsOfGreeting));
    const wave=document.createElement('span');wave.className='sl5-wave';wave.setAttribute('aria-hidden','true');wave.textContent='👋';greeting.append(wave);
    cancelAnimationFrame(current.frame);
    clearTimeout(current.timer);
    const allowed=()=>active===current&&valid();
    const greetOnWhite=()=>{
      if(!allowed()){if(active===current)finish();return;}
      const card=document.createElement('div');card.className='sl5-greeting-card';
      if(portrait){portrait.className='sl5-avatar';card.append(portrait);}
      card.append(greeting);screen.querySelector('.sl5-white').replaceChildren(card);
      stage(current,'greeting');live.textContent=wordsOfGreeting;
      current.final=setTimeout(()=>{if(active===current)finish();},reduced.matches?360:890);
    };
    if(reduced.matches)greetOnWhite();
    else{
      const exit=()=>{
        if(!allowed()){if(active===current)finish();return;}
        clearTimeout(current.intro);stage(current,'loop');measureCover();stage(current,'exiting');
        const end=screen.querySelector('.sl5-cover-white').getAnimations?.().find(a=>a.animationName==='sl5-whiten');
        const handoff=()=>{if(current.phase==='exiting'){clearTimeout(current.final);greetOnWhite();}};
        end?.finished.then(handoff,()=>{});
        current.final=setTimeout(handoff,end?360:300);
      };
      current.final=setTimeout(exit,Math.max(0,650-(performance.now()-current.start)));
    }
    return true;
  }
  function preview(pre,scheme){
    appearance({pre,scheme});screen.hidden=false;
    screen.getAnimations?.({subtree:true}).forEach(a=>{a.currentTime=0;a.play();});
  }
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')finish();});
  addEventListener('storage',e=>{if(active&&(e.key===null||e.key==='token'||e.key==='login'))finish();});
  addEventListener('pagehide',finish);
  addEventListener('resize',()=>{if(active&&(active.phase==='entering'||active.phase==='exiting'))measureCover();});
  root.SiteBootLoader={begin,finish,greet,revealed,preview,preferences,route,wait,track,closeRoute,syncReports};
})(globalThis);
