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

  </div>`;
  globalThis.SiteLoadingDecor={markup};
})();

/* Phase-aware first screen: no waiting after data is ready, no overlays during refresh. */
(function(root){
  'use strict';
  const presets=new Set(['classic','pixel','style','comic']);
  const systemDark=matchMedia('(prefers-color-scheme: dark)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const jobs={news:['Новости','Загружаем ленту новостей'],calc:['Калькулятор бонуса','Подготавливаем графики'],boot:['SUPER PROдажник','Открываем рабочее пространство'],analytics:['Аналитика','Готовим показатели и графики'],cards:['Карточки','Собираем показатели по салонам'],forecast:['Прогноз','Готовим план и факт'],reports:['Отчёты','Готовим данные отчёта'],results:['Месяц','Собираем итоги месяца'],dayres:['Итоги дня','Собираем данные за день'],days:['По дням','Готовим динамику по дням'],vmr:['ВМР','Готовим замеры и сводку'],dl:['Сотрудники ДЛ','Собираем показатели сотрудников'],tmbonus:['Бонус ТМ','Готовим показатели бонуса'],teambonus:['Бонус команды','Готовим показатели команды'],pivot:['Сводная таблица','Собираем строки отчёта'],tariffs:['Группы тарифов','Готовим данные по тарифам'],recon:['Сопоставления','Готовим карточки для сравнения'],receiptquality:['Журнал расхождений','Готовим список чеков'],pulse:['Weekly Pulse','Собираем итоги недели'],diag:['Диагноз','Готовим показатели'],summary:['Сводка','Собираем ключевые показатели'],point:['Мой салон','Готовим данные салона'],main:['Результаты','Готовим личные показатели'],bonus:['Мой бонус','Готовим показатели бонуса'],attach:['Аттачмент','Собираем показатели по чекам'],rating:['Рейтинг','Готовим список участников'],tasks:['Задания','Готовим список заданий'],auth:['Входы','Готовим журнал входов'],access:['Доступы','Готовим список доступов'],links:['Ссылки','Готовим рабочие ссылки']};
  Object.assign(jobs,{details:['Детали продаж','Готовим детали продаж'],sim:['Детализация СИМ','Готовим детализацию СИМ'],dlbonus:['Бонус сотрудников ДЛ','Собираем показатели бонуса'],vmrmanual:['Ручные замеры ВМР','Загружаем анкеты'],vmraction:['История действий','Загружаем действия'],dayplan:['План на день','Собираем план по салонам'],
    attdash:['Аналитика чеков','Собираем показатели по чекам'],
    receipts:['Чеки без допов','Загружаем чеки для комментариев'],
    vmrreview:['Анкеты на разбор','Загружаем проверки'],
    moderation:['Модерация новостей','Загружаем очередь на проверку']});
  const markup='<div class="sl-notification sl-sr" role="status" aria-live="polite"></div><div class="sl-screen" hidden aria-hidden="true"></div>';
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let host,screen,live,active=null;
  function art(key,text,refresh=false){
    const [label,caption]=jobs[key];
    return `${refresh?'':globalThis.SiteLoadingDecor.markup}<div class="sl-center"><div class="sl-art" aria-hidden="true"><span class="sl-ornament">${'<i></i>'.repeat(9)}</span><span class="sl-signal"></span><span class="sl-mark"><svg viewBox="0 0 64 64" focusable="false"><use href="#lg"></use></svg></span></div><strong class="sl-job">${label}</strong><span class="sl-status">${escape(text||caption)}</span><span class="sl-prog" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>`;
  }
  function mount(){
    if(host?.isConnected&&screen?.parentNode===host&&live?.parentNode===host)return screen;
    host?.remove();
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
  const jobKey=key=>Object.hasOwn(jobs,key)?key:'reports';
  function wait(key,text){
    // Section, subtab and dialog use the same pane. A filter never changes its size.
    return pendingMarkup(jobKey(key),text);
  }
  function notice(key,text){return pendingMarkup(jobKey(key),text,true);}
  function pendingMarkup(key,text,refresh=false){
    const root=document.documentElement;
    const pre=reportPreset();
    return `<div class="${dark(root.dataset.theme)?'sl-dark':''}" data-sl-report="${key}"${refresh?' data-sl-progress':''}><div class="sl-surface sl-report sl-${pre}" role="status">${art(key,text,refresh)}</div></div>`;
  }
  const inFlight=new WeakMap(), reportTracks=new Set();
  function endTrack(entry){
    const {target,panel,busy}=entry;
    entry.observer?.disconnect();
    reportTracks.delete(entry);
    panel.remove();
    if(inFlight.get(target)!==entry)return;
    inFlight.delete(target);
    if(busy===null)target.removeAttribute('aria-busy');else target.setAttribute('aria-busy',busy);
  }
  function resetReports(){
    for(const entry of reportTracks)endTrack(entry);
  }
  function track(target,key,text){
    if(!target?.isConnected)return ()=>{};
    const previous=inFlight.get(target);
    const busy=previous?previous.busy:target.getAttribute('aria-busy');
    if(previous)endTrack(previous);
    const parser=document.createElement('template');
    parser.innerHTML=notice(key,text);
    const panel=parser.content.firstElementChild;
    target.prepend(panel);
    const entry={target,panel,busy,observer:null};
    target.setAttribute('aria-busy','true');
    inFlight.set(target,entry);reportTracks.add(entry);
    // Watch only direct child lists along the target's ancestor chain.
    // A removed report must release its indicator and references even while its request is pending.
    if(typeof MutationObserver==='function'){
      let parents=[];
      const observeParents=()=>{
        const chain=[];
        for(let node=target;node;node=node.parentNode)chain.push(node);
        if(chain.length===parents.length&&chain.every((node,i)=>node===parents[i]))return;
        entry.observer.disconnect();parents=chain;
        for(const node of chain)entry.observer.observe(node,{childList:true});
      };
      entry.observer=new MutationObserver(()=>{
        if(!target.isConnected||panel.parentNode!==target){endTrack(entry);return;}
        observeParents();
      });
      observeParents();
    }
    return ()=>endTrack(entry);
  }
  const reportPreset=()=>({px:'pixel',bk:'style',cm:'comic'})[document.documentElement.dataset.ios]||'classic';
  function syncReports(){
    const darkMode=dark(document.documentElement.dataset.theme);
    const className='sl-surface sl-report sl-'+reportPreset();
    for(const panel of document.querySelectorAll('[data-sl-report]')){
      if(panel.classList.contains('sl-dark')!==darkMode)panel.classList.toggle('sl-dark',darkMode);
      const surface=panel.firstElementChild;
      if(surface&&surface.className!==className)surface.className=className;
    }
  }
  systemDark.addEventListener?.('change',syncReports);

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
    active=null;current.observer?.disconnect();clearTimeout(current.timer);clearTimeout(current.intro);clearTimeout(current.final);cancelAnimationFrame(current.frame);
    screen.hidden=true;screen.classList.remove('sl-ready','sl5-running','sl5-entering','sl5-exiting','sl5-greeting');
    const white=screen.querySelector('.sl5-white');
    if(white){white.hidden=true;white.replaceChildren();}
    live.textContent='';
    releaseApp(current);
    for(const resolve of current.after)resolve();
  }
  function revealed(){return active?new Promise(resolve=>active.after.push(resolve)):Promise.resolve();}
  function begin(app,get){
    finish();
    appearance(preferences(typeof get==='function'?get:()=>null));
    if(getComputedStyle(screen).position!=='fixed')return false; // preserve the inline fallback if the stylesheet failed
    active={app,inert:app?.hasAttribute('inert'),busy:app?.getAttribute('aria-busy'),timer:0,intro:0,final:0,frame:0,start:performance.now(),after:[]};
    app?.setAttribute('inert','');app?.setAttribute('aria-busy','true');
    screen.hidden=false;
    screen.classList.add('sl5-running');
    const current=active;
    if(typeof MutationObserver==='function'){
      const chain=()=>{const nodes=[];for(let n=app?.parentNode;n;n=n.parentNode)nodes.push(n);return nodes;};
      const parents=chain();
      current.observer=new MutationObserver(()=>{
        const now=chain();
        if(active===current&&(!host.isConnected||screen.parentNode!==host||live.parentNode!==host||!screen.isConnected||screen.hidden||app&&!app.isConnected||now.length!==parents.length||now.some((n,i)=>n!==parents[i])))finish();
      });
      for(const node of new Set([document.body,host,...parents]))current.observer.observe(node,{childList:true});
      current.observer.observe(screen,{attributes:true,attributeFilter:['hidden']});
    }
    if(!reduced.matches){
      measureCover();stage(current,'entering');
      current.intro=setTimeout(()=>stage(current,'loop'),500);
    }else stage(current,'loop');
    current.frame=requestAnimationFrame(()=>{if(active===current)live.textContent='Загружаем данные';});
    // A very slow or stalled network returns control to the existing inline loader/retry.
    current.timer=setTimeout(()=>{
      if(active!==current)return;
      finish(); // The same in-page panel remains until data, error or a new attempt.
    },12000);
    return true;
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
    let portrait=null,greetingCard=null;
    const mountPortrait=()=>{
      if(!greetingCard||!portrait||!greetingCard.isConnected||active!==current||!valid())return;
      portrait.className='sl5-avatar';
      if(portrait.parentElement!==greetingCard)greetingCard.prepend(portrait);
    };
    // A verified, decoded photo may arrive after the welcome begins. Attach it
    // only while this very greeting is active; never extend the loading time.
    Promise.resolve(avatar).then(img=>{
      if(active!==current||!valid()||!(img instanceof HTMLImageElement)||!img.naturalWidth)return;
      portrait=img;mountPortrait();
    }).catch(()=>{});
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
      greetingCard=card;
      card.append(greeting);screen.querySelector('.sl5-white').replaceChildren(card);
      mountPortrait();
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
  function setBootStatus(text){
    if(!active)return;
    const status=screen.querySelector('.sl-status');
    if(status)status.textContent=text;
    live.textContent=text;
  }
  const motionVisibility=()=>document.documentElement.toggleAttribute('data-sl-paused',document.hidden);
  document.addEventListener('visibilitychange',motionVisibility);
  motionVisibility();
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')finish();});
  addEventListener('storage',e=>{if(active&&(e.key===null||e.key==='token'||e.key==='login'))finish();});
  addEventListener('pagehide',()=>{finish();resetReports();});
  addEventListener('resize',()=>{if(active&&(active.phase==='entering'||active.phase==='exiting'))measureCover();});
  root.SiteBootLoader={begin,finish,greet,revealed,preview,preferences,wait,notice,track,resetReports,syncReports,setBootStatus};
})(globalThis);
