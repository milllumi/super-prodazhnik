/* TM journal presentation. Permissions and journal retrieval stay in the application. */
(function(){
  'use strict';
  let active=null;
  const FILTER_LABELS=[['all','Все сотрудники'],['w7','Были за 7 дней'],['old','Не заходили 14+ дней'],['never','Ни разу не заходили'],['fail','Были ошибки PIN'],['requests','Заявки на PIN']];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=s=>String(s??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/gu,' ').trim();
  const cap=80;
  const scope=()=>typeof store==='undefined'?'':JSON.stringify([store.get('login'),store.get('token')]);
  const isoDay=d=>[d.getFullYear(),auPad(d.getMonth()+1),auPad(d.getDate())].join('-');
  const shortDate=d=>auPad(d.getDate())+'.'+auPad(d.getMonth()+1);
  const number=v=>new Intl.NumberFormat('ru-RU').format(v);
  function employeeWord(n){
    const t=n%10,h=n%100;
    return h>=11&&h<=14?'сотрудников':t===1?'сотрудник':t>=2&&t<=4?'сотрудника':'сотрудников';
  }
  function chartData(S){
    const days=[], map=new Map();
    for(let i=29;i>=0;i--){
      const d=new Date(S.now);d.setHours(0,0,0,0);d.setDate(d.getDate()-i);
      const key=d.toDateString(), all=new Set();map.set(key,all);days.push({d,id:isoDay(d),all});
    }
    for(const entry of S.ev){
      if(entry.ev==='ошибка PIN'||entry.ev==='Сброс PIN ТМ')continue;
      map.get(entry.t.toDateString())?.add(entry.name);
    }
    return days.map(({d,id,all})=>({d,id,n:all.size}));
  }
  function badge(text,state=''){
    return `<span class="tma-badge${state?' tma-'+state:''}">${esc(text)}</span>`;
  }
  function stat(t,n,help,state=''){
    return `<div${state?' data-stat="'+state+'"':''}><dt>${esc(t)}</dt><dd class="num">${number(n)}</dd><small>${esc(help)}</small></div>`;
  }
  function dailyReadout(d){
    if(!d)return 'Нет данных за период';
    return `<time datetime="${d.id}">${shortDate(d.d)}</time> <span>·</span> ${number(d.n)} ${employeeWord(d.n)}`;
  }
  function plot(ctx){
    const days=ctx.days.slice(-ctx.period), mx=Math.max(1,...days.map(x=>x.n));
    const step=Math.max(1,Math.ceil(mx/4)), high=step*4;
    if(!days.some(x=>x.id===ctx.day))ctx.day=days.at(-1)?.id;
    const marks=[high,3*step,2*step,step,0].map((n,i)=>`<span style="inset-block-start:${i*25}%">${number(n)}</span>`).join('');
    const lbls=days.map((r,i)=>{
      const show=days.length===7||i===0||i===days.length-1||(i+1)%7===0;
      return show?`<span style="inset-inline-start:${(i+.5)/days.length*100}%" class="${i===0?'tma-first':i===days.length-1?'tma-last':''}">${shortDate(r.d)}</span>`:'';
    }).join('');
    const items=days.map(r=>{
      const on=r.id===ctx.day;
      return `<button type="button" class="tma-day" data-tma-day="${r.id}" tabindex="${on?0:-1}" aria-pressed="${on}" aria-label="${shortDate(r.d)}: ${number(r.n)} ${employeeWord(r.n)}" data-tip="${esc(shortDate(r.d))}&#10;${esc(number(r.n)+' '+employeeWord(r.n))}" style="--tma-pct:${(r.n/high*100).toFixed(2)}%"><i aria-hidden="true"></i></button>`;
    }).join('');
    return `<div class="tma-graphic" data-copy-chart-graphic="Активность сотрудников по дням">
      <div class="tma-axes" aria-hidden="true">${marks}</div><div class="tma-plot"><div class="tma-gridlines" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="tma-columns" data-chart-pointer role="group" aria-label="Активность по датам" style="--tma-days:${days.length}">${items}</div><div class="tma-dates" aria-hidden="true">${lbls}</div></div></div>
      <p class="tma-readout tma-visually-hidden" data-tma-readout role="status"></p>`;
  }
  function displayRows(ctx){
    const {S}=ctx, now=S.now;
    const filter={all:()=>true,w7:x=>x.last&&x.last.t>=S.d7,old:x=>!x.last||x.last.t<now-14*864e5,never:x=>!x.last,fail:x=>x.fails>0,requests:x=>ctx.accounts.get(x.name)?.resetRequests?.length>0}[ctx.filter]||(()=>true);
    const query=norm(ctx.search), terms=query?query.split(' '):[];
    return S.rows.filter(x=>filter(x)&&terms.every(w=>norm(x.name+' '+x.role).includes(w))).sort((a,b)=>Number(!!ctx.accounts.get(b.name)?.resetRequests?.length)-Number(!!ctx.accounts.get(a.name)?.resetRequests?.length)||(b.last?b.last.t:0)-(a.last?a.last.t:0));
  }
  function resetRequests(ctx,x,i){
    const account=ctx.accounts.get(x.name);
    if(x.gone||account?.canReset!==true)return '';
    const rows=Array.isArray(account.resetRequests)?account.resetRequests:[];
    return rows.map(r=>`<div style="border-top:1px solid var(--line,#bbb);margin-top:5px;padding-top:5px"><small>Заявка ${esc(r.label)} · ${esc(auFmt(new Date(r.created)))}</small><div style="display:flex;flex-wrap:wrap;gap:4px">
      <button type="button" class="chipb" style="text-align:center;min-height:44px" data-tma-reset="${i}" data-request="${esc(r.id)}" data-decision="approve">Подтвердить</button>
      <button type="button" class="chipb" style="text-align:center;min-height:44px" data-tma-reset="${i}" data-request="${esc(r.id)}" data-decision="reject">Отклонить</button></div></div>`).join('');
  }
  function staffRows(ctx){
    const rows=displayRows(ctx);
    const detail=r=>r.last?(ctx.S.now-r.last.t<=3*864e5?'good':ctx.S.now-r.last.t<=14*864e5?'warn':'bad'):'neutral';
    return rows.map(x=>{
      const i=ctx.userIndex.get(x.name);
      return `<tr><th scope="row"><button type="button" class="tma-person" data-tma-person="${i}" title="${esc(x.name)}" aria-label="История входов: ${esc(x.name)}">${esc(short2(x.name))}</button>${x.gone?'<small>Нет в «Доступе»</small>':''}</th>
      <td>${esc(x.role)||'—'}</td><td>${x.last?badge(auAgo(x.last.t,ctx.S.now),detail(x))+'<small><time datetime="'+x.last.t.toISOString()+'">'+auFmt(x.last.t)+'</time></small>':'Ни разу'}</td>
      <td class="num">${number(x.days)}</td><td class="num">${number(x.logins)}</td><td class="num">${x.fails?badge(number(x.fails),'warn'):'0'}</td><td>${esc(x.dev)||'—'}</td><td><span>${ctx.accounts.get(x.name)?.resetPending?'Ожидает нового PIN':x.pin?'Задан':'Не задан'}</span>${resetRequests(ctx,x,i)}</td></tr>`;
    }).join('')||'<tr><td class="tma-empty" colspan="8">Нет сотрудников по фильтру</td></tr>';
  }
  function eventRows(ctx){
    const who=ctx.who, list=(who==null?ctx.S.ev:ctx.S.ev.filter(e=>e.name===who)).slice(0,cap);
    return list.map(e=>{
      const flag=e.ev==='ошибка PIN'?'warn':e.ev==='вход'?'good':'';
      return `<div class="tma-event"><time datetime="${e.t.toISOString()}" class="num">${auFmt(e.t)}</time><div>${badge(e.ev||'Событие',flag)}${who==null?`<b title="${esc(e.name)}">${esc(short2(e.name))}</b>`:''}${e.dev?`<small>${esc(e.dev)}</small>`:''}</div></div>`;
    }).join('')||'<p class="tma-empty">Событий пока нет.</p>';
  }
  function options(ctx){
    return '<option value="">Все сотрудники</option>'+ctx.S.rows.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru')).map(x=>`<option value="${ctx.userIndex.get(x.name)}"${ctx.who===x.name?' selected':''}>${esc(short2(x.name))}</option>`).join('');
  }
  function pane(r){
    if(!r||r.error){
      active=null;
      return `<div class="card empty">${r?.error==='forbidden'?'Раздел доступен только ТМ.':'Не удалось загрузить журнал входов.'}</div>`;
    }
    const S=auStats(r),key=scope(), prior=active?.key===key?active:null;
    const userIndex=new Map(S.rows.map((x,i)=>[x.name,i]));
    const ctx=active={S,key,userIndex,accounts:new Map((r.users||[]).map(u=>[u.name,u])),period:prior?.period??7,day:prior?.day,filter:prior?.filter||'all',search:prior?.search||'',who:userIndex.has(prior?.who)?prior.who:null,days:chartData(S)};
    const active7=S.rows.filter(x=>x.last&&x.last.t>=S.d7).length;
    const never=S.rows.filter(x=>!x.last&&!x.gone).length, total=S.rows.filter(x=>!x.gone).length;
    const errors7=S.ev.filter(e=>e.ev==='ошибка PIN'&&e.t>=S.d7).length;
    return `<div class="tma">
      <header class="tma-page"><p class="tma-kicker">Контроль · Территориальный менеджер</p><h1>Входы</h1><p class="tma-muted">Активность сотрудников и журнал событий.</p></header>
      <dl class="tma-stats">${stat('Сотрудников с доступом',total,'в списке «Доступ»')}${stat('Были за 7 дней',active7,'уникальных сотрудников','good')}${stat('Ни разу не заходили',never,'за всё время',never?'warn':'')}${stat('Ошибок PIN за 7 дней',errors7,'события, не сотрудники',errors7?'warn':'')}</dl>
      <div class="tma-layout"><div class="tma-main">
      <section class="tma-card"><div class="tma-cardhead"><div><h2>Активность по дням</h2><p class="tma-muted">Уникальные сотрудники, входы и визиты без ошибок PIN.</p></div>
      <div class="tma-segment" role="group" aria-label="Период графика">${[7,30].map(n=>`<button type="button" data-tma-period="${n}" aria-pressed="${ctx.period===n}">${n} дней</button>`).join('')}</div></div>
      <div data-tma-chart>${plot(ctx)}</div></section>
      <section class="tma-card"><div class="tma-cardhead"><div><h2>Кто и когда заходил</h2><p class="tma-muted">Выберите сотрудника, чтобы открыть его историю. Подтверждайте только заявку, номер которой назвал лично сотрудник.</p></div></div>
      <div class="tma-tools"><button type="button" class="chipb" data-tma-reload-requests>Обновить заявки</button><label class="tma-sr" for="tmaSearch">Поиск сотрудника</label><input id="tmaSearch" type="search" class="tma-field" placeholder="Поиск сотрудника" value="${esc(ctx.search)}"><label class="tma-sr" for="tmaFilter">Фильтр сотрудников</label><select class="tma-field" id="tmaFilter">${FILTER_LABELS.map(([id,text])=>`<option value="${id}"${ctx.filter===id?' selected':''}>${text}</option>`).join('')}</select></div>
      <div data-tma-reset-status role="status" aria-live="polite"></div><div class="tma-tablewrap" tabindex="0" role="region" aria-label="Таблица входов сотрудников"><table class="tma-table"><thead><tr><th scope="col">Сотрудник</th><th scope="col">Роль</th><th scope="col">Последняя активность</th><th scope="col">Дней (30 д)</th><th scope="col">Входов (30 д)</th><th scope="col">Ошибок PIN (30 д)</th><th scope="col">Устройство</th><th scope="col">PIN</th></tr></thead><tbody data-tma-staff>${staffRows(ctx)}</tbody></table></div></section></div>
      <aside class="tma-card tma-history" id="auHist" aria-labelledby="tmaHistoryHead"><div class="tma-cardhead"><div><h2 id="tmaHistoryHead" tabindex="-1">${ctx.who==null?'Последние события':esc(short2(ctx.who))}</h2><p class="tma-muted">История сотрудника или всех сотрудников.</p></div></div>
      <label class="tma-sr" for="tmaWho">Сотрудник в журнале</label><select class="tma-field" id="tmaWho">${options(ctx)}</select>
      <div class="tma-events" data-tma-events aria-label="События журнала">${eventRows(ctx)}</div>
      <p class="tma-muted tma-foot">Вход, создание PIN, сброс ТМ, ошибка PIN и визит. Визиты фиксируются не чаще раза в час. IP-адреса не сохраняются.</p></aside>
      </div></div>`;
  }
  async function resetPin(ctx,person,button,valid,refresh,host){
    const account=ctx.accounts.get(person),msg=host.querySelector('[data-tma-reset-status]');
    const requestId=button.dataset.request,decision=button.dataset.decision;
    if(!valid()||!account?.canReset||!account.resetRequests?.some(r=>r.id===requestId)||button.disabled||typeof DEMO==='undefined'||DEMO)return;
    const siblings=button.parentElement.querySelectorAll('button'),old=button.textContent;
    siblings.forEach(b=>b.disabled=true);button.textContent='Проверяем…';msg.textContent='';
    const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),30000);
    try{
      const r=await api({action:'tm_pin_reset',token:store.get('token'),target:person,requestId,decision},{signal:ac.signal});
      if(!valid())return;
      if(r?.ok){
        account.resetRequests=account.resetRequests.filter(x=>x.id!==requestId);
        if(decision==='approve'){account.resetPending=true;msg.textContent='Заявка подтверждена. Сотрудник установит новый PIN на устройстве, с которого отправил заявку.';}
        else msg.textContent='Заявка отклонена. PIN не изменён.';
        refresh();return;
      }
      msg.textContent=({forbidden:'Сотрудник вне вашего доступа.',auth:'Сеанс завершён.',reset_disabled:'Сброс временно недоступен.',request_expired:'Заявка больше не действует. Обновите журнал.'})[r?.error]||'Действие не подтверждено.';
    }catch(_){if(valid())msg.textContent='Ответ не получен. Обновите журнал перед повтором.';}
    finally{clearTimeout(timer);if(valid()&&account.resetRequests?.some(r=>r.id===requestId)){siblings.forEach(b=>b.disabled=false);button.textContent=old;}}
  }
  function bind(){
    const host=document.getElementById('m-auth'), ctx=active;
    if(!host||!ctx||!host.querySelector('.tma'))return;
    const valid=()=>active===ctx&&ctx.key===scope()&&host.querySelector('.tma');
    const paintStaff=()=>{host.querySelector('[data-tma-staff]').innerHTML=staffRows(ctx);};
    const daySelect=id=>{
      ctx.day=id;
      host.querySelectorAll('[data-tma-day]').forEach(button=>{
        const on=button.dataset.tmaDay===id;button.setAttribute('aria-pressed',String(on));button.tabIndex=on?0:-1;
      });
      host.querySelector('[data-tma-readout]').innerHTML=dailyReadout(ctx.days.find(d=>d.id===id));
    };
    const updateWho=(id,move=false)=>{
      ctx.who=id===''?null:(ctx.S.rows[Number(id)]?.name??null);
      host.querySelector('#tmaWho').value=ctx.who==null?'':String(ctx.userIndex.get(ctx.who));
      const heading=host.querySelector('#tmaHistoryHead');
      heading.textContent=ctx.who==null?'Последние события':short2(ctx.who);
      host.querySelector('[data-tma-events]').innerHTML=eventRows(ctx);
      if(move){
        heading.focus({preventScroll:true});
        host.querySelector('#auHist').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
    };
    host.onclick=e=>{
      if(!valid())return;
      const button=e.target.closest('button');
      if(!button)return;
      if(button.hasAttribute('data-tma-period')){
        const period=Number(button.dataset.tmaPeriod);
        if(period===ctx.period||!([7,30].includes(period)))return;
        ctx.period=period;
        host.querySelectorAll('[data-tma-period]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
        host.querySelector('[data-tma-chart]').innerHTML=plot(ctx);
      }else if(button.hasAttribute('data-tma-day'))daySelect(button.dataset.tmaDay);
      else if(button.hasAttribute('data-tma-reload-requests'))loadAuth(true);
      else if(button.hasAttribute('data-tma-reset'))resetPin(ctx,ctx.S.rows[Number(button.dataset.tmaReset)]?.name,button,valid,()=>loadAuth(true),host);
      else if(button.hasAttribute('data-tma-person'))updateWho(button.dataset.tmaPerson,true);
    };
    host.onkeydown=e=>{
      if(!valid())return;
      const button=e.target.closest('[data-tma-day]');
      if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      const curr=ctx.days.slice(-ctx.period),i=curr.findIndex(d=>d.id===button.dataset.tmaDay);
      if(i<0)return;
      const k=e.key==='Home'?0:e.key==='End'?curr.length-1:i+(e.key==='ArrowRight'?1:-1);
      e.preventDefault();
      const target=host.querySelectorAll('[data-tma-day]')[Math.max(0,Math.min(curr.length-1,k))];
      if(target){button.tabIndex=-1;target.tabIndex=0;target.focus({preventScroll:true});}
    };
    host.oninput=e=>{
      if(valid()&&e.target.id==='tmaSearch'){ctx.search=e.target.value;paintStaff();}
    };
    host.onchange=e=>{
      if(!valid())return;
      if(e.target.id==='tmaFilter'){ctx.filter=e.target.value;paintStaff();}
      else if(e.target.id==='tmaWho')updateWho(e.target.value);
    };
  }
  globalThis.TMControlAuth={pane,bind,reset:()=>{active=null;}};
})();
