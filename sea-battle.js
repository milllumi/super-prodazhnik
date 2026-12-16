(function(root){'use strict';
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fmt=n=>Number(n).toLocaleString('ru-RU');
const date=d=>d?d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4):'—';
function model(rows,s,e,type){
 const selected=rows.filter(r=>(!type||r.type===type)&&(!s||r.s===s)&&(!e||r.e===e)), shops=new Map(), people=new Map(), days=new Map();
 for(const r of selected){shops.set(r.s,(shops.get(r.s)||0)+1);const key=r.e||'__unknown';const p=people.get(key)||{n:r.n,count:0};p.count++;people.set(key,p);days.set(r.d,(days.get(r.d)||0)+1);}
 return {selected,shops,people,days};
}
function validDate(d){
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;
 const ms=Date.parse(d+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===d;
}
function validReport(r){
 if(!r||r.error||r.version!==2||r.role!=='ТМ'||r.first!=='2026-12-07'||!Array.isArray(r.salons)||!Array.isArray(r.checks))return false;
 if(r.latest!==''&&!validDate(r.latest))return false;
 const ids=new Set();
 for(const s of r.salons){
  if(!s||typeof s.id!=='string'||!s.id||typeof s.n!=='string'||!s.n.trim()||ids.has(s.id))return false;
  ids.add(s.id);
 }
 const seen=new Set();
 for(const x of r.checks){
  if(!x||!ids.has(x.s)||!['smart','pack'].includes(x.type)||typeof x.c!=='string'||!x.c||typeof x.id!=='string'||!x.id||typeof x.e!=='string'||typeof x.n!=='string'||!x.n.trim()||!validDate(x.d)||x.d<r.first||x.d>r.latest)return false;
  const key=JSON.stringify([x.s,x.d,x.c,x.type]);
  if(seen.has(key))return false;
  seen.add(key);
 }
 return true;
}
function mount(host,result){
 if(!validReport(result)){
  host.innerHTML='<div class="card empty" role="status">Не удалось проверить целостность данных Морского боя. <button type="button" class="chipb">Повторить</button></div>';
  host.querySelector('button').onclick=()=>root.loadSeaBattle?.();
  return;
 }
 const names=new Map(result.salons.map(x=>[x.id,x.n])), all=result.checks.filter(x=>names.has(x.s)&&['smart','pack'].includes(x.type));
 const categories={smart:{title:'Смартфоны',threshold:'от 40 000 ₽'},pack:{title:'Пакеты услуг',threshold:'от 2 990 ₽'}};
 const states={smart:{s:'',e:'',day:'',limit:50},pack:{s:'',e:'',day:'',limit:50}};
 let type='smart',state=states[type],rows=all.filter(x=>x.type===type);
 host.innerHTML='<div class="sea-battle"><header class="rdash-heading"><p class="rdash-kicker">Территория ТМ · с 07.12.2026</p><h1>Морской бой</h1><p class="rdash-context">Два независимых направления продаж</p></header><div class="sb-directions" role="group" aria-label="Направление продаж"><button type="button" class="card sb-direction" data-type="smart" aria-pressed="true"><span>Смартфоны</span><small>от 40 000 ₽</small><b class="num" data-total="smart"></b><small>чеков за период</small></button><button type="button" class="card sb-direction" data-type="pack" aria-pressed="false"><span>Пакеты услуг</span><small>от 2 990 ₽</small><b class="num" data-total="pack"></b><small>чеков за период</small></button></div><h2 class="sb-active-title" data-sb="title"></h2><div class="card sb-filters"><label>Торговая точка<select data-sb="shop"></select></label><label>Сотрудник<select data-sb="person"></select></label><button type="button" class="chipb" data-sb="reset">Сбросить</button></div><div class="sb-kpis" data-sb="kpis" aria-live="polite"></div><section class="card sb-chart"><h2>Динамика продаж</h2><p class="sub">Количество подходящих чеков по дням · нажмите на столбец для детализации</p><div data-sb="chart"></div><p class="sub" data-sb="period"></p></section><div class="sb-grid"><section class="card sb-panel"><div class="sb-head"><h2>Чеки</h2><span class="sub" data-sb="count"></span></div><div data-sb="list"></div><button type="button" class="chipb" data-sb="more" hidden>Показать ещё</button></section><aside class="sb-aside"><section class="card sb-panel"><h2>По торговым точкам</h2><div data-sb="shops"></div></section><section class="card sb-panel"><h2>По сотрудникам</h2><div data-sb="people"></div></section></aside></div></div>';
 const $=k=>host.querySelector('[data-sb="'+k+'"]');
 // Report-local filter geometry is an explicit accessibility contract across all themes.
 for(const key of ['shop','person','reset']){const el=$(key);el.style.setProperty('--rb-managed-min','44px');el.style.setProperty('min-height','44px','important');el.style.setProperty('height','auto','important');el.style.setProperty('box-sizing','border-box','important');}
 function options(el,items,value){el.replaceChildren(...items.map(([id,n])=>new Option(n,id)));el.value=items.some(([id])=>id===value)?value:'';return el.value;}
 const directions=Array.from(host.querySelectorAll('[data-type]'));
 for(const button of directions){const key=button.dataset.type;button.querySelector('[data-total]').textContent=result.latest>=result.first?fmt(all.filter(r=>r.type===key).length):'—';button.onclick=()=>switchType(key);}
 function switchType(key){type=key;state=states[key];rows=all.filter(r=>r.type===key);directions.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===key)));host.querySelector('.sea-battle').dataset.direction=key;$('title').textContent=categories[key].title+' '+categories[key].threshold;state.s=options($('shop'),[['','Все торговые точки'],...names],state.s);employees();render();}
 function employees(){const m=new Map(rows.filter(r=>(!state.s||r.s===state.s)&&r.e).map(r=>[r.e,r.n]));state.e=options($('person'),[['','Все сотрудники'],...Array.from(m).sort((a,b)=>a[1].localeCompare(b[1],'ru'))],state.e);}
 const tally=(entries)=>entries.length?entries.map(([n,v])=>'<div class="sb-rank"><span>'+h(n)+'</span><b class="num">'+fmt(v)+'</b></div>').join(''):'<p class="sub">Нет подходящих чеков</p>';
 function render(){
  const m=model(rows,state.s,state.e), shown=state.day?m.selected.filter(r=>r.d===state.day):m.selected, a=model(shown,'','');
  $('kpis').innerHTML=[['Подходящие чеки',shown.length],['Точки с продажами',a.shops.size],['Сотрудники с продажами',Array.from(a.people.keys()).filter(k=>k!=='__unknown').length]].map(([n,v])=>'<div class="card sb-kpi"><span>'+n+'</span><b class="num">'+(result.latest>=result.first?fmt(v):'—')+'</b></div>').join('');
  if(result.latest>=result.first){
    const dates=[];for(let d=new Date(result.first+'T00:00:00Z');d.toISOString().slice(0,10)<=result.latest;d.setUTCDate(d.getUTCDate()+1))dates.push(d.toISOString().slice(0,10));
    const max=Math.max(1,...m.days.values());
    $('chart').innerHTML='<div class="sb-scroll"><div class="sb-bars">'+dates.map(d=>{const n=m.days.get(d)||0;return '<button type="button" data-day="'+d+'" aria-pressed="'+(state.day===d)+'" aria-label="'+date(d)+': '+n+' чеков"><span class="num">'+n+'</span><i style="height:'+Math.max(2,n/max*105)+'px"></i><small>'+d.slice(8,10)+'.'+d.slice(5,7)+'</small></button>'}).join('')+'</div></div>';
    $('chart').querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{state.day=state.day===b.dataset.day?'':b.dataset.day;state.limit=50;render();$('chart').querySelector('[data-day="'+b.dataset.day+'"]')?.focus({preventScroll:true});});
  }else $('chart').innerHTML='<p class="sub">Нет выгрузки за период отчёта.</p>';
  $('period').textContent='Данные по '+date(result.latest)+(state.day?' · выбран день '+date(state.day):'');
  $('count').textContent=result.latest>=result.first?fmt(shown.length)+' чеков':'Нет данных';
  $('list').innerHTML=shown.length?'<div class="sb-scroll"><table><thead><tr><th>Торговая точка</th><th>Номер чека</th><th>ФИО сотрудника</th></tr></thead><tbody>'+shown.slice(0,state.limit).map(r=>'<tr><td>'+h(names.get(r.s))+'</td><td class="num">'+h(r.c)+'<small>'+date(r.d)+'</small></td><td>'+h(r.n)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="empty">'+(result.latest>=result.first?'Подходящих чеков нет':'Данные за период ещё не загружены')+'</p>';
  $('more').hidden=shown.length<=state.limit;
  $('shops').innerHTML=result.latest<result.first?'<p class="sub">Нет данных за период</p>':tally([...names].filter(([s])=>!state.s||state.s===s).map(([s,n])=>[n,a.shops.get(s)||0]).sort((x,y)=>y[1]-x[1]));
  $('people').innerHTML=result.latest<result.first?'<p class="sub">Нет данных за период</p>':tally([...a.people.values()].map(p=>[p.n,p.count]).sort((x,y)=>y[1]-x[1]));
 }
 function clearDay(){state.day='';state.limit=50;}
 $('shop').onchange=()=>{state.s=$('shop').value;employees();clearDay();render()};
 $('person').onchange=()=>{state.e=$('person').value;clearDay();render()};
 $('reset').onclick=()=>{state.s=state.e='';$('shop').value='';employees();clearDay();render()};
 $('more').onclick=()=>{state.limit+=50;render();if($('more').hidden)$('list').querySelector('tbody tr:last-child')?.setAttribute('tabindex','-1');};
 switchType('smart');
}
root.SeaBattle={mount,model,validReport};
})(typeof globalThis!=='undefined'?globalThis:this);
