/* Phase-aware first screen: no waiting after data is ready, no overlays during refresh. */
(function(root){
  'use strict';
  const presets=new Set(['classic','pixel','style','comic']);
  const systemDark=matchMedia('(prefers-color-scheme: dark)');
  const icons={trend:'M3 19V5m0 14h18M6 15l4-4 4 2 6-7m-5 0h5v5',cards:'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v5H4zM14 15h6v5h-6z',chart:'M4 20h16M6 16v-4m6 4V8m6 8V4',doc:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',eye:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zm10-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',people:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 8v-2a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v2m1-14a3 3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v2',clock:'M12 4a8 8 0 1 1 0 16 8 8 0 1 1 0-16zm0 3v5l3 2',point:'M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zm0-13a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',prize:'M7 4h10v6a5 5 0 0 1-10 0zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4m-4 3v5m-4 0h8',check:'M5 4h14v16H5zM8 12l3 3 5-6'};
  const jobs={boot:['SUPER PROдажник','Открываем рабочее пространство',''],analytics:['Аналитика','Готовим показатели и графики','chart'],cards:['Карточки','Собираем показатели по салонам','cards'],forecast:['Прогноз','Готовим план и факт','trend'],reports:['Отчёты','Готовим данные отчёта','doc'],results:['Месяц','Собираем итоги месяца','chart'],dayres:['Итоги дня','Собираем данные за день','clock'],days:['По дням','Готовим динамику по дням','clock'],vmr:['ВМР','Готовим замеры и сводку','eye'],dl:['Сотрудники ДЛ','Собираем показатели сотрудников','people'],tmbonus:['Бонус ТМ','Готовим показатели бонуса','prize'],teambonus:['Бонус команды','Готовим показатели команды','prize'],pivot:['Сводная таблица','Собираем строки отчёта','cards'],tariffs:['Группы тарифов','Готовим данные по тарифам','doc'],recon:['Сопоставления','Готовим карточки для сравнения','doc'],receiptquality:['Журнал расхождений','Готовим список чеков','check'],pulse:['Weekly Pulse','Собираем итоги недели','trend'],diag:['Диагноз','Готовим показатели','check'],summary:['Сводка','Собираем ключевые показатели','chart'],point:['Мой салон','Готовим данные салона','point'],main:['Результаты','Готовим личные показатели','chart'],bonus:['Мой бонус','Готовим показатели бонуса','prize'],attach:['Аттачмент','Собираем показатели по чекам','check'],rating:['Рейтинг','Готовим список участников','prize'],tasks:['Задания','Готовим список заданий','check'],auth:['Входы','Готовим журнал входов','clock'],access:['Доступы','Готовим список доступов','people'],links:['Ссылки','Готовим рабочие ссылки','doc']};
  const markup='<div class="sl-notification sl-sr" role="status" aria-live="polite"></div><div class="sl-screen" hidden aria-hidden="true"></div>';
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let host,screen,live,active=null,entry=null;
  function art(key){
    const [label,caption,path]=jobs[key];
    return `<div class="sl-center"><div class="sl-art" aria-hidden="true"><span class="sl-ornament">${'<i></i>'.repeat(9)}</span><span class="sl-signal"></span><span class="sl-mark"><svg viewBox="0 0 64 64" focusable="false"><use href="#lg"></use></svg></span>${path?`<span class="sl-route"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[path]}"/></svg></span>`:''}</div><strong class="sl-job">${label}</strong><span class="sl-status">${caption}</span><span class="sl-prog" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>`;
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
    screen.innerHTML=art('boot');
  }
  function route(from,to){
    entry=from!==to&&jobs[to]&&to!=='boot'?to:null;
  }
  function wait(key,plain){
    // Only the synchronous work of an explicit section entry can opt in.
    if(!entry||entry!==key||!jobs[key]||document.documentElement.hasAttribute('data-theme-wipe'))
      return '<div class="card empty" role="status">'+escape(plain)+'</div>';
    const root=document.documentElement;
    const pre=reportPreset();
    return `<div class="${dark(root.dataset.theme)?'sl-dark':''}" data-sl-report="${key}"><div class="sl-surface sl-report sl-${pre}" role="status">${art(key)}</div></div>`;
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
    screen.getAnimations?.({subtree:true}).forEach(a=>{a.currentTime=0;a.play();});
  }
  document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')finish();});
  root.SiteBootLoader={begin,finish,preview,preferences,route,wait,closeRoute,syncReports};
})(globalThis);
